import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { jsonrepair } from "jsonrepair";
import { getFriendlyAiError } from "../utils/aiErrorHandler";
import { formatHindiDate } from "../lib/dateUtils";
import { lookupMalwaKnowledge, MalwaKnowledgeLookupResult } from "../data/malwaAgriKnowledge";

function isQuotaError(error: any): boolean {
  const status = error?.status || error?.code;
  const msg = (error?.message || String(error)).toLowerCase();
  return status === 429 || status === 'RESOURCE_EXHAUSTED' || msg.includes('429') || msg.includes('quota') || msg.includes('resource_exhausted');
}

export const PRIMARY_GEMINI_MODEL = "gemini-3.6-flash";
export const FALLBACK_GEMINI_MODEL = "gemini-3.5-flash";
export const TERTIARY_GEMINI_MODEL = "gemini-3.5-flash-lite";
export const CANDIDATE_GEMINI_MODELS = [
  "gemini-3.6-flash",
  "gemini-3.5-flash",
  "gemini-3.5-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-3.1-flash-lite"
];

const modelFailureCooldowns = new Map<string, number>();
let searchGroundingCooldownUntil = 0;

export function isModelTemporarilyUnhealthy(model: string): boolean {
  const expiry = modelFailureCooldowns.get(model);
  if (!expiry) return false;
  if (Date.now() > expiry) {
    modelFailureCooldowns.delete(model);
    return false;
  }
  return true;
}

export function markModelTemporaryFailure(model: string, error: any) {
  const status = error?.status || error?.code;
  const msg = (error?.message || String(error)).toLowerCase();
  if (status === 404 || msg.includes('404') || msg.includes('is not found for api version')) {
    modelFailureCooldowns.set(model, Date.now() + 5 * 60 * 1000);
    return;
  }
  if (
    status === 503 ||
    status === 429 ||
    msg.includes('503') ||
    msg.includes('high demand') ||
    msg.includes('429') ||
    msg.includes('quota') ||
    msg.includes('resource_exhausted') ||
    msg.includes('ai_request_timeout') ||
    msg.includes('timeout')
  ) {
    modelFailureCooldowns.set(model, Date.now() + 90 * 1000);
  }
}

export function getPrioritizedModels(models: string[] = CANDIDATE_GEMINI_MODELS): string[] {
  const healthy = models.filter(m => !isModelTemporarilyUnhealthy(m));
  const cooling = models.filter(m => isModelTemporarilyUnhealthy(m));
  return healthy.length > 0 ? [...healthy, ...cooling] : models;
}

const getAI = (userApiKey?: string) => {
  // STRICT USER-SPECIFIC API KEY: We never fall back to shared/central environment keys
  const apiKey = userApiKey?.trim();
  
  if (!apiKey || apiKey === "") {
    return null;
  }
  
  return new GoogleGenAI({ apiKey });
};

export interface ChemicalItem {
  medicineName: string;
  dosagePump: string;
  dosageAcre?: string;
  instructions?: string;
}

export interface OrganicItem {
  methodName: string;
  dosage: string;
  instructions?: string;
}

export interface DiseaseAnalysis {
  analysis: string;
  keywords: string[];
  cropName?: string;
  problemType?: string;
  diseaseName?: string;
  severity?: string;
  symptoms?: string[];
  chemicalControl?: ChemicalItem[];
  organicControl?: OrganicItem[];
  preventionTips?: string[];
  shopNotice?: string;
}

/**
 * Resolves a scientifically accurate disease/pest name if the model
 * returned generic text like "लक्षण आधारित रोग रिपोर्ट" or left it blank.
 */
function resolveDefinitiveDiseaseName(
  rawDiseaseName: string | undefined,
  cropName: string,
  problemType: string,
  symptoms: string[] = []
): string {
  const name = (rawDiseaseName || '').trim();
  const lower = name.toLowerCase();
  const symptomStr = symptoms.join(' ').toLowerCase();

  const isGeneric = 
    !name ||
    name === 'लक्षण आधारित रोग रिपोर्ट' ||
    name === 'लक्षण आधारित रोग' ||
    name === 'लक्षण आधारित रिपोर्ट' ||
    name === 'विस्तृत रिपोर्ट' ||
    name === 'लक्षित समस्या' ||
    lower.includes('symptoms based') ||
    lower.includes('symptom based') ||
    lower.includes('लक्षण आधारित');

  if (!isGeneric) {
    return name;
  }

  const crop = cropName.toLowerCase();

  // Crop-specific pathology deduction
  if (crop.includes('टमाटर') || crop.includes('tomato')) {
    if (symptomStr.includes('पीला') && (symptomStr.includes('मुड़') || symptomStr.includes('curl'))) {
      return 'टमाटर पर्ण कुंचन वायरस (Tomato Leaf Curl Virus)';
    }
    if (symptomStr.includes('जीवाणु') || symptomStr.includes('bacterial')) {
      return 'टमाटर जीवाणु धब्बा रोग (Bacterial Spot - Xanthomonas spp.)';
    }
    return 'टमाटर अगेती झुलसा रोग (Early Blight - Alternaria solani)';
  }

  if (crop.includes('सोयाबीन') || crop.includes('soybean')) {
    if (symptomStr.includes('पीला मोज़ेक') || symptomStr.includes('yellow mosaic') || (symptomStr.includes('पीलापन') && symptomStr.includes('शिरा'))) {
      return 'सोयाबीन पीला मोज़ेक वायरस (Yellow Mosaic Virus)';
    }
    if (problemType.includes('कीट') || symptomStr.includes('इल्ली') || symptomStr.includes('छेद')) {
      return 'सोयाबीन सेमीलूपर एवं तंबाकू इल्ली प्रकोप (Spodoptera litura)';
    }
    return 'सोयाबीन अल्टरनेरिया पत्ती धब्बा रोग (Alternaria Leaf Spot - Alternaria spp.)';
  }

  if (crop.includes('मिर्च') || crop.includes('chilli')) {
    if (symptomStr.includes('मुड़') || symptomStr.includes('नाव') || symptomStr.includes('सिकुड़')) {
      return 'मिर्च पर्ण कुंचन रोग (Chilli Leaf Curl Virus / Thrips)';
    }
    return 'मिर्च फल सड़न एवं एन्थ्रेक्नोज (Anthracnose / Dieback - Colletotrichum capsici)';
  }

  if (crop.includes('लहसुन') || crop.includes('garlic') || crop.includes('प्याज') || crop.includes('onion')) {
    if (symptomStr.includes('बैंगनी') || symptomStr.includes('purple')) {
      return 'बैंगनी धब्बा रोग (Purple Blotch - Alternaria porri)';
    }
    return 'पत्ती झुलसा एवं थ्रिप्स प्रकोप (Stemphylium Blight / Thrips)';
  }

  if (crop.includes('कपास') || crop.includes('cotton')) {
    if (problemType.includes('कीट') || symptomStr.includes('रस चूसक')) {
      return 'कपास रस चूसक कीट / सफेद मक्खी प्रकोप (Whitefly / Thrips)';
    }
    return 'कपास पत्ती मरोड़ रोग (Cotton Leaf Curl Virus)';
  }

  if (crop.includes('गेहूं') || crop.includes('wheat')) {
    return 'गेहूं का पीला / भूरा रतुआ (Yellow / Brown Rust - Puccinia spp.)';
  }

  if (crop.includes('चना') || crop.includes('gram') || crop.includes('chickpea')) {
    if (symptomStr.includes('इल्ली') || symptomStr.includes('घंटी')) {
      return 'चना फली छेदक इल्ली (Helicoverpa armigera)';
    }
    return 'चना उकठा रोग (Fusarium Wilt - Fusarium oxysporum)';
  }

  // Deduce from problemType
  if (problemType.includes('रस चूसक') || symptomStr.includes('रस चूसक') || symptomStr.includes('थ्रिप्स')) {
    return `${cropName} रस चूसक कीट प्रकोप (Thrips / Aphid Infestation)`;
  }
  if (problemType.includes('इल्ली') || problemType.includes('चबाने') || symptomStr.includes('इल्ली')) {
    return `${cropName} इल्ली / सुंडी प्रकोप (Caterpillar / Borer Infestation)`;
  }
  if (problemType.includes('जीवाणु') || symptomStr.includes('जीवाणु')) {
    return `${cropName} जीवाणु धब्बा रोग (Bacterial Leaf Spot)`;
  }
  if (problemType.includes('फफूंद') || symptomStr.includes('धब्बा') || symptomStr.includes('झुलसा')) {
    return `${cropName} पत्ती धब्बा व झुलसा रोग (Leaf Blight / Spot)`;
  }

  return `${cropName} स्वास्थ्य सुरक्षा एवं रोग प्रबंधन`;
}

/**
 * Standard CIBRC-approved verified fallback treatments for Indian crops
 * ensuring that the treatment plan cards are NEVER empty in any scan report.
 */
function resolveDefaultTreatments(
  cropName: string,
  problemType: string,
  diseaseName: string
): { chemicalControl: ChemicalItem[]; organicControl: OrganicItem[] } {
  const combined = `${cropName} ${problemType} ${diseaseName}`.toLowerCase();

  // 1. Chewing Pests / Caterpillars / Borers
  if (combined.includes('इल्ली') || combined.includes('सुंडी') || combined.includes('सेमीलूपर') || combined.includes('chewing') || combined.includes('borer') || combined.includes('caterpillar') || combined.includes('spodoptera')) {
    return {
      chemicalControl: [
        {
          medicineName: "कोराजन (Coragen) - क्लोरेंट्रानिलिप्रोल 18.5% SC",
          dosagePump: "6-7 मिली प्रति 15 लीटर पंप",
          dosageAcre: "60 मिली प्रति एकड़ (शामगढ़ बीघा: 35-40 मिली)",
          instructions: "इल्लियों की शुरुआती अवस्था व अंडों से निकलते ही सर्वोत्तम नियंत्रण प्रदान करता है।"
        },
        {
          medicineName: "प्रोक्लेम / एमामेक्टिन बेंजोएट 5% SG",
          dosagePump: "8-10 ग्राम प्रति 15 लीटर पंप",
          dosageAcre: "100 ग्राम प्रति एकड़ (शामगढ़ बीघा: 60-70 ग्राम)",
          instructions: "शाम के समय छिड़काव करें जब इल्लियां पत्तियों पर भोजन के लिए बाहर आती हैं।"
        }
      ],
      organicControl: [
        {
          methodName: "बवेरिया बासियाना (Beauveria bassiana 1.15% WP)",
          dosage: "40-50 ग्राम प्रति 15 लीटर पंप",
          instructions: "शाम के समय नम मौसम में जैविक इल्ली नाशक के रूप में छिड़कें।"
        },
        {
          methodName: "नीम का तेल (Neem Oil 10,000 PPM)",
          dosage: "40-50 मिली प्रति 15 लीटर पंप",
          instructions: "इल्लियों के अंडों और छोटी सूंडियों की रोकथाम के लिए उपयोगी।"
        }
      ]
    };
  }

  // 2. Sucking Pests / Thrips / Aphids / Whiteflies / Mites
  if (combined.includes('रस चूसक') || combined.includes('थ्रिप्स') || combined.includes('सफेद मक्खी') || combined.includes('माहू') || combined.includes('एफिड') || combined.includes('तेला') || combined.includes('sucking') || combined.includes('thrips') || combined.includes('whitefly')) {
    return {
      chemicalControl: [
        {
          medicineName: "कॉन्फिडोर / इमिडाक्लोप्रिड 17.8% SL",
          dosagePump: "8-10 मिली प्रति 15 लीटर पंप",
          dosageAcre: "100-125 मिली प्रति एकड़ (शामगढ़ बीघा: 60-80 मिली)",
          instructions: "पत्तियों की निचली सतह पर जहाँ रस चूसक कीट छिपे रहते हैं, अच्छी तरह स्प्रे करें।"
        },
        {
          medicineName: "एक्टारा / थायमेथोक्सम 25% WG",
          dosagePump: "10-12 ग्राम प्रति 15 लीटर पंप",
          dosageAcre: "150 ग्राम प्रति एकड़ (शामगढ़ बीघा: 90-100 ग्राम)",
          instructions: "सिस्टेमिक कीटनाशक है जो पूरे पौधे में रस चूसक कीटों को निष्क्रिय करता है।"
        }
      ],
      organicControl: [
        {
          methodName: "नीम का तेल (Neem Oil 10,000 PPM)",
          dosage: "40-50 मिली प्रति 15 लीटर पंप",
          instructions: "स्टीकर या थोड़े साबुन के घोल के साथ मिलाकर शाम के समय स्प्रे करें।"
        },
        {
          methodName: "वर्टिसिलियम लेकानी (Verticillium lecanii 1.15% WP)",
          dosage: "40-50 ग्राम प्रति 15 लीटर पंप",
          instructions: "रस चूसक कीटों और सफेद मक्खी के विरुद्ध प्रभावी जैविक नियंत्रण।"
        }
      ]
    };
  }

  // 3. Bacterial Diseases
  if (combined.includes('जीवाणु') || combined.includes('बैक्टीरिया') || combined.includes('bacterial')) {
    return {
      chemicalControl: [
        {
          medicineName: "स्ट्रेप्टोसाइक्लिन (Streptocycline) + ब्लाइटॉक्स (कॉपर ऑक्सीक्लोराइड 50% WP)",
          dosagePump: "6 ग्राम स्ट्रेप्टोसाइक्लिन + 40 ग्राम कॉपर ऑक्सीक्लोराइड प्रति 15 लीटर पंप",
          dosageAcre: "60 ग्राम + 500 ग्राम प्रति एकड़ (शामगढ़ बीघा: 35 ग्राम + 300 ग्राम)",
          instructions: "जीवाणु जनित धब्बों को रोकने के लिए मौसम साफ होने पर तुरंत स्प्रे करें।"
        },
        {
          medicineName: "कासु-बी / कासुगामाइसिन 3% SL",
          dosagePump: "30-35 मिली प्रति 15 लीटर पंप",
          dosageAcre: "400-500 मिली प्रति एकड़ (शामगढ़ बीघा: 250-300 मिली)",
          instructions: "पत्तियों के घावों में बैक्टीरिया के प्रसार को रोकने में अत्यधिक प्रभावी।"
        }
      ],
      organicControl: [
        {
          methodName: "स्यूडोमोनास फ्लोरोसेंस (Pseudomonas fluorescens 1% WP)",
          dosage: "40-50 ग्राम प्रति 15 लीटर पंप",
          instructions: "जैविक जीवाणुनाशक के रूप में पौधों पर अच्छी तरह छिड़काव करें।"
        }
      ]
    };
  }

  // 4. Default Fungal (झुलसा, धब्बा, रतुआ, पाउडरी, अल्टरनेरिया, आदि)
  return {
    chemicalControl: [
      {
        medicineName: "साफ (SAAF) - कार्बेंडाजिम 12% + मैनकोजेब 63% WP",
        dosagePump: "35-40 ग्राम प्रति 15 लीटर पंप",
        dosageAcre: "400-500 ग्राम प्रति एकड़ (शामगढ़ बीघा: 250-300 ग्राम)",
        instructions: "रोग के लक्षण दिखते ही पत्तियों के दोनों तरफ अच्छी तरह छिड़काव करें।"
      },
      {
        medicineName: "कस्टोडिया (Custodia) - एजोक्सीस्ट्रोबिन 11% + डिफेनोकोनाजोल 18.3% SC",
        dosagePump: "15-18 मिली प्रति 15 लीटर पंप",
        dosageAcre: "200-250 मिली प्रति एकड़ (शामगढ़ बीघा: 120-150 मिली)",
        instructions: "गंभीर संक्रमण में त्वरित सिस्टेमिक व कॉन्टैक्ट सुरक्षा प्रदान करता है।"
      }
    ],
    organicControl: [
      {
        methodName: "नीम का तेल (Neem Oil 10,000 PPM)",
        dosage: "35-40 मिली प्रति 15 लीटर पंप",
        instructions: "फंगल बीजाणुओं के प्रसार को रोकने के लिए शाम को साफ पानी में स्प्रे करें।"
      },
      {
        methodName: "ट्राइकोडर्मा विरिडी (Trichoderma viride 1% WP)",
        dosage: "40-50 ग्राम प्रति 15 लीटर पंप",
        instructions: "जैविक फफूंदनाशक के रूप में पत्तियों या जड़ क्षेत्र में छिड़कें।"
      }
    ]
  };
}

/**
 * Safely normalizes and extracts a complete DiseaseAnalysis object
 * ensuring accurate diagnosis names and non-empty treatment lists.
 */
function parseDiseaseResponse(rawText: string): DiseaseAnalysis {
  try {
    const parsed = cleanAndParseJson<DiseaseAnalysis>(rawText);
    if (parsed && typeof parsed === 'object') {
      const cleanAnalysis = (parsed.analysis || rawText).replace(/<br\s*\/?>/gi, '\n');
      const cropName = parsed.cropName || 'पहचानी गई फसल';
      const problemType = parsed.problemType || 'फसल रोग / कीट प्रकोप';
      const symptoms = Array.isArray(parsed.symptoms) && parsed.symptoms.length > 0
        ? parsed.symptoms
        : ['पत्तियों या तने पर दिखाई देने वाले विशिष्ट लक्षण'];

      const diseaseName = resolveDefinitiveDiseaseName(
        parsed.diseaseName,
        cropName,
        problemType,
        symptoms
      );

      // Enforce non-empty chemical and organic recommendations
      let chemicalControl = Array.isArray(parsed.chemicalControl) && parsed.chemicalControl.length > 0
        ? parsed.chemicalControl
        : [];
      let organicControl = Array.isArray(parsed.organicControl) && parsed.organicControl.length > 0
        ? parsed.organicControl
        : [];

      if (chemicalControl.length === 0 || organicControl.length === 0) {
        const defaults = resolveDefaultTreatments(cropName, problemType, diseaseName);
        if (chemicalControl.length === 0) {
          chemicalControl = defaults.chemicalControl;
        }
        if (organicControl.length === 0) {
          organicControl = defaults.organicControl;
        }
      }

      return {
        analysis: cleanAnalysis,
        keywords: Array.isArray(parsed.keywords) && parsed.keywords.length > 0 
          ? parsed.keywords 
          : ['कीटनाशक', 'फफूंदनाशक', 'साफ', 'कस्टोडिया', 'कोराजन', 'कृषि सुरक्षा'],
        cropName,
        problemType,
        diseaseName,
        severity: parsed.severity || 'मध्यम (Moderate)',
        symptoms,
        chemicalControl,
        organicControl,
        preventionTips: Array.isArray(parsed.preventionTips) && parsed.preventionTips.length > 0 
          ? parsed.preventionTips 
          : ['खेत की नियमित निगरानी करें', 'सही मात्रा में सुबह या शाम को छिड़काव करें', 'फसल में जलभराव न होने दें'],
        shopNotice: parsed.shopNotice
      };
    }
  } catch (parseErr) {
    console.warn("[parseDiseaseResponse] JSON parse notice, recovering text analysis:", parseErr);
  }

  // Graceful text recovery fallback
  const cleanText = rawText.replace(/```(?:json)?/gi, '').replace(/```/g, '').trim();
  const fallbackDefaults = resolveDefaultTreatments('पहचानी गई फसल', 'फफूंद जनित रोग', 'पत्ती धब्बा व झुलसा रोग');
  
  return {
    analysis: cleanText.replace(/<br\s*\/?>/gi, '\n'),
    keywords: ['कीटनाशक', 'फफूंदनाशक', 'साफ', 'कस्टोडिया', 'कृषि सुरक्षा'],
    cropName: 'पहचानी गई फसल',
    problemType: 'फफूंद जनित रोग (Fungal Disease)',
    diseaseName: 'पत्ती धब्बा व झुलसा रोग (Leaf Spot / Blight)',
    severity: 'मध्यम (Moderate)',
    symptoms: ['पत्तियों पर धब्बे और पीलापन दिखाई दे रहा है', 'संक्रमित पत्तियों का सूखना'],
    chemicalControl: fallbackDefaults.chemicalControl,
    organicControl: fallbackDefaults.organicControl,
    preventionTips: ['दवा का सही मात्रा में सुबह या शाम छिड़काव करें', 'नियमित रूप से खेत की निगरानी करें']
  };
}

export async function detectDisease(base64Image: string | string[], userApiKey?: string, language: 'hi' | 'en' = 'hi'): Promise<DiseaseAnalysis> {
  const ai = getAI(userApiKey);
  if (!ai) throw new Error("GEMINI_KEY_NOT_SET");
  
  const imageList: string[] = Array.isArray(base64Image) ? base64Image : [base64Image];
  if (imageList.length === 0) {
    throw new Error("NO_IMAGE_PROVIDED");
  }

  const isMultiple = imageList.length > 1;

  const pathologyInstructions = `You are a Senior Agricultural Scientist and Expert Plant Pathologist for Falsawdiya Krishi Bazaar in Madhya Pradesh, India.
Examine the attached photo(s) with clinical precision to diagnose the exact crop problem.

CRITICAL DIAGNOSIS REQUIREMENTS:
1. **Accurate Crop Identification**:
   - Determine the exact crop (e.g. टमाटर (Tomato), सोयाबीन (Soybean), मिर्च (Chilli), प्याज (Onion), लहसुन (Garlic), कपास (Cotton), गेहूं (Wheat), चना (Gram), मक्का (Maize), सरसों (Mustard), मटर (Peas), आदि).

2. **Definitive Differential Diagnosis (STRICT RULE: NO HEDGING)**:
   - Perform a differential plant pathology diagnosis: analyze lesion shape, chlorotic halos, concentric rings, target board spots, water-soaked margins, fungal spores, bacterial specking, leaf curling, vein clearing, or pest feeding signatures.
   - You MUST identify the specific disease or pest name (e.g. "टमाटर अगेती झुलसा (Early Blight - Alternaria solani)", "सोयाबीन अल्टरनेरिया पत्ती धब्बा रोग (Alternaria Leaf Spot)", "मिर्च पर्ण कुंचन वायरस (Chilli Leaf Curl Virus)", "बैक्टीरियल लीफ स्पॉट (Xanthomonas)", "थ्रिप्स प्रकोप (Thrips Infestation)").
   - STRICT PROHIBITION: NEVER use generic labels like "लक्षण आधारित रोग", "लक्षण आधारित रोग रिपोर्ट", "Symptoms Based Diagnosis", or "अज्ञात रोग". Always name the primary diagnosed disease with scientific / pathogen name.

3. **Mandatory Chemical Treatment (Chemical Control)**:
   - You MUST recommend at least 2 to 3 specific CIBRC-registered chemical treatments.
   - For each item, provide:
     * medicineName: Popular trade name + active technical ingredient (e.g. "साफ (SAAF) - कार्बेंडाजिम 12% + मैनकोजेब 63% WP", "कस्टोडिया - एजोक्सीस्ट्रोबिन 11% + डिफेनोकोनाजोल 18.3% SC", "कोराजन - क्लोरेंट्रानिलिप्रोल 18.5% SC", "कॉन्फिडोर - इमिडाक्लोप्रिड 17.8% SL")
     * dosagePump: Precise dose for 15-20 Liter knapsack spray pump (e.g. "35-40 ग्राम प्रति 15 लीटर पंप" or "8-10 मिली प्रति 15 लीटर पंप")
     * dosageAcre: Dose per Acre and local Pucca Bigha (e.g. "400-500 ग्राम प्रति एकड़ (250-300 ग्राम प्रति बीघा)")
     * instructions: Spray timing, foliage coverage, or safety instructions.
   - chemicalControl array MUST NOT be empty.

4. **Mandatory Organic & Bio Control**:
   - Recommend at least 1 to 2 proven biological or organic treatments (e.g. Neem Oil 10,000 PPM, Trichoderma viride, Beauveria bassiana, Pseudomonas fluorescens) with pump dosage and instructions.
   - organicControl array MUST NOT be empty.

5. **Observed Symptoms**:
   - 3 to 5 clear, pointwise diagnostic symptoms visible in the photo.

6. **Prevention, Precautions & Strict Compatibility Safety**:
   - 2 to 4 actionable agricultural management practices (crop rotation, clean drainage, balanced fertilizer, spray precautions).
   - MANDATORY COMPATIBILITY RULE: NEVER suggest mixing incompatible items in chemicalControl, organicControl, instructions, or preventionTips:
     * Never advise mixing live bio-agents (Trichoderma, Mycorrhiza, Rhizobium, PSB, Pseudomonas, Beauveria) with Sulphur or chemical fungicides/copper in the same tank/application — instruct separate days/methods.
     * Fixed Copper fungicides (Blue Copper / Copper Oxychloride / Copper Hydroxide) must be instructed to spray ALONE in the tank unless explicitly label-approved.
     * Never suggest mixing Calcium Nitrate with Sulphate/Sulphur or Phosphate fertilizers in tank/fertigation, nor Phosphates (DAP/NPK) with Zinc Sulphate (lock-up).
     * Clearly separate Tank Mixing vs Fertigation vs Soil Application, and never claim a Jar Test proves chemical efficacy, microbe survival, or crop safety.

7. **Format**:
   - Respond in ${language === 'en' ? 'English' : 'Hindi'} with respectful, farmer-friendly, professional tone (no emojis).
   - NEVER use HTML tags like <br> or <p>. Return valid structured JSON.`;

  const prompt = isMultiple
    ? `${pathologyInstructions}
       
       Note: You are provided with ${imageList.length} different photos of the same crop/plant problem. Cross-reference all photos to achieve maximum diagnostic certainty.`
    : pathologyInstructions;

  const parts: any[] = [{ text: prompt }];

  // Dynamic MIME type detection from Base64 Data URL (prevents invalid argument error on PNG/WebP)
  imageList.forEach((img) => {
    let mimeType = "image/jpeg";
    if (img.startsWith("data:")) {
      const match = img.match(/^data:([^;]+);base64,/);
      if (match && match[1]) {
        mimeType = match[1];
      }
    }
    const cleanData = img.split(',')[1] || img;
    parts.push({
      inlineData: {
        mimeType,
        data: cleanData
      }
    });
  });

  const systemInstruction = language === 'en'
    ? "You are a senior plant pathologist representing 'Falsawdiya Krishi Bazaar' (Shamgarh, MP). Hours: 8:00 AM to 8:00 PM daily. Respond only in English using natural, correct grammar. NEVER include HTML tags like <br> or <p>. Return structured JSON."
    : "You are a senior plant pathologist representing 'फल्सावदिया कृषि बाजार' (Falsawdiya Krishi Bazar). Located in Shamgarh, MP. Shop address: Dimple Chauraha, Near Kshatriya Khati Manglik Bhawan, Shamgarh (458883). Hours: 8:00 AM to 8:00 PM daily. Respond only in Hindi using natural, correct grammar. STRICT RULE: ONLY use 'फल्सावदिया' for the name. Never use 'फालसावदिया'. NEVER include HTML tags like <br> or <p>. Return structured JSON.";

  // Schema with enforced required fields to prevent empty diagnosis or missing treatment plan
  const responseSchema = {
    type: "OBJECT" as any,
    properties: {
      analysis: { type: "STRING", description: "Complete comprehensive text report in Hindi without HTML tags" },
      cropName: { type: "STRING", description: "Crop name in Hindi with English in brackets, e.g. टमाटर (Tomato)" },
      problemType: { type: "STRING", description: "Category: फफूंद जनित रोग, जीवाणु जनित रोग, रस चूसक कीट, चबाने वाले कीट, या पोषक तत्व कमी" },
      diseaseName: { type: "STRING", description: "Definitive disease or pest name with scientific name. NEVER use generic 'लक्षण आधारित रोग'." },
      severity: { type: "STRING", description: "Severity level: 'सामान्य (Mild)' or 'मध्यम (Moderate)' or 'गंभीर (Severe)'" },
      symptoms: { type: "ARRAY" as any, items: { type: "STRING" }, description: "Pointwise list of observed symptoms" },
      chemicalControl: {
        type: "ARRAY" as any,
        items: {
          type: "OBJECT" as any,
          properties: {
            medicineName: { type: "STRING", description: "Trade name + Active technical formulation" },
            dosagePump: { type: "STRING", description: "Dose for 15-20L spray pump" },
            dosageAcre: { type: "STRING", description: "Dose per acre or bigha" },
            instructions: { type: "STRING", description: "Directions for spraying and precautions" }
          },
          required: ["medicineName", "dosagePump", "dosageAcre", "instructions"]
        },
        description: "2 to 3 specific recommended chemical treatments"
      },
      organicControl: {
        type: "ARRAY" as any,
        items: {
          type: "OBJECT" as any,
          properties: {
            methodName: { type: "STRING", description: "Bio-agent or organic practice name" },
            dosage: { type: "STRING", description: "Dosage per pump or acre" },
            instructions: { type: "STRING", description: "Directions for use" }
          },
          required: ["methodName", "dosage", "instructions"]
        },
        description: "1 to 2 organic or biological control methods"
      },
      preventionTips: { type: "ARRAY" as any, items: { type: "STRING" }, description: "Pointwise list of precautions" },
      shopNotice: { type: "STRING" },
      keywords: { type: "ARRAY" as any, items: { type: "STRING" } }
    },
    required: [
      "cropName",
      "problemType",
      "diseaseName",
      "severity",
      "symptoms",
      "chemicalControl",
      "organicControl",
      "preventionTips",
      "analysis",
      "keywords"
    ]
  };

  // 3-Tier Resilient Model Failover Chain
  // gemini-3.6-flash -> gemini-3.5-flash -> gemini-3.5-flash-lite
  const candidateModels = [
    PRIMARY_GEMINI_MODEL,  // gemini-3.6-flash
    FALLBACK_GEMINI_MODEL, // gemini-3.5-flash
    TERTIARY_GEMINI_MODEL  // gemini-3.5-flash-lite
  ];

  let response: any = null;
  let lastError: any = null;

  for (const model of candidateModels) {
    // 1. Try with structured responseSchema
    try {
      response = await ai.models.generateContent({
        model,
        contents: { parts },
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema
        }
      });
      if (response?.text) {
        console.log(`[detectDisease] Successfully analyzed with ${model}`);
        break;
      }
    } catch (schemaErr: any) {
      console.warn(`[detectDisease] Model ${model} structured attempt notice:`, schemaErr?.status, schemaErr?.message);
      
      // 2. Retry with same model without strict schema (json mode only)
      try {
        response = await ai.models.generateContent({
          model,
          contents: { parts },
          config: {
            systemInstruction: `${systemInstruction} Return valid JSON output adhering to standard disease analysis structure.`,
            responseMimeType: "application/json"
          }
        });
        if (response?.text) {
          console.log(`[detectDisease] Successfully analyzed with ${model} (fallback JSON mode)`);
          break;
        }
      } catch (jsonErr: any) {
        lastError = jsonErr;
        console.warn(`[detectDisease] Model ${model} failed, switching to next candidate model...`, jsonErr?.status, jsonErr?.message);
      }
    }
  }

  if (!response?.text) {
    const friendlyError = getFriendlyAiError(lastError);
    if (friendlyError.type === 'key_missing' || friendlyError.type === 'key_invalid') {
      throw friendlyError;
    }
    throw new Error(friendlyError.message || "फसल बीमारी की जांच नहीं हो सकी। कृपया पुनः प्रयास करें।");
  }

  return parseDiseaseResponse(response.text);
}


export interface ReportChatMessage {
  role: 'user' | 'model';
  text: string;
}

export interface DiseaseReportChatInput {
  reportAnalysis: string;
  userQuestion: string;
  chatHistory: ReportChatMessage[];
  location?: string;
  weatherSummary?: string;
  userApiKey?: string;
  language?: 'hi' | 'en';
}

export async function askDiseaseReportChat({
  reportAnalysis,
  userQuestion,
  chatHistory,
  location = "शामगढ़, मंदसौर, मध्य प्रदेश",
  weatherSummary = "सामान्‍य",
  userApiKey,
  language = 'hi'
}: DiseaseReportChatInput): Promise<string> {
  try {
    const ai = getAI(userApiKey);
    if (!ai) throw new Error("GEMINI_KEY_NOT_SET");

    const historyPrompt = chatHistory && chatHistory.length > 0 
      ? chatHistory.map(m => `${m.role === 'user' ? (language === 'en' ? 'Farmer' : 'किसान') : (language === 'en' ? 'AI Agronomist' : 'AI विशेषज्ञ')}: ${m.text}`).join('\n')
      : (language === 'en' ? 'No prior conversation' : 'कोई पूर्व बातचीत नहीं');

    const queryMode = classifyKrishiQueryMode(userQuestion, chatHistory as KrishiChatTurn[]);
    const isCompatibilityOrChemical = queryMode === 'high_risk';

    const systemInstruction = `You are a senior agricultural advisor and plant pathologist at 'Falsawdiya Krishi Bazaar' (Shamgarh, Mandsaur, MP).
Respond only in ${language === 'en' ? 'English' : 'Hindi'} using natural, correct grammar (no emojis).

Scan Report context:
-------------------------------------------
${reportAnalysis}
-------------------------------------------
Location: ${location}
Weather: ${weatherSummary}

Strict Guidelines:
1. Respond only in ${language === 'en' ? 'English' : 'Hindi'} using natural, correct grammar.
2. Provide clear, point-wise actionable agronomy advice with dosages per 15L/20L pump and per acre.
3. MANDATORY COMPATIBILITY & CROSS-CHECK RULE (Before recommending ANY mixture or 2+ products):
   - NEVER blindly recommend mixing fertilizers, chemicals, fungicides, or biologicals together.
   - Internally verify compatibility via Google Search BEFORE answering across Tank Mix, Fertigation (concentrated stock), and Soil Application:
     * Calcium (e.g. Calcium Nitrate) + Sulphate/Sulphur OR Phosphate -> precipitation risk in tank/fertigation; keep separate.
     * Phosphate (DAP/SSP/MAP/NPK) + Zinc Sulphate/Metal Sulphate -> insoluble Zinc Phosphate lock-up; distinguish Sulphate salts vs Chelated (Zn-EDTA) and application gaps.
     * Mycorrhiza, Trichoderma, Rhizobium, PSB, Azotobacter -> especially protect from Sulphur (fungicidal effect) & chemical fungicides; verify microbe safety and separate timing.
     * Fixed Copper (Blue Copper / Copper Oxychloride / Copper Hydroxide) -> spray alone in tank mix unless explicitly label-approved; distinguish fixed Copper from Chelated Copper-EDTA (check pH/label, avoid alkaline/lime-sulphur/herbicides/bio-fungicides).
   - Never treat a physical Jar Test as proof of chemical efficacy, biological microbe survival, or crop safety.
   - If verified compatibility data is unavailable or uncertain, advise applying separately and checking product labels / Falsawdiya Krishi Bazaar.
4. When products are confirmed compatible on label and asked for tank-mixing order: (1. Water, 2. WDG, 3. WP, 4. SC, 5. EC, 6. SL, 7. Adjuvant).
5. Stock Neutrality & Professional Local Verification: NEVER state whether any product or medicine is currently available ("उपलब्ध है") or unavailable ("उपलब्ध नहीं है") in stock. Always provide full technical, dosage, and safety details, and politely advise the farmer to visit 'Falsawdiya Krishi Bazaar' (फल्सावदिया कृषि बाजार) for local confirmation of availability and suitability.`;

    const prompt = `Previous conversation:
${historyPrompt}

Farmer's question:
"${userQuestion}"`;

    let responseText: string | null = null;
    let lastError: any = null;

    if (isCompatibilityOrChemical && Date.now() >= searchGroundingCooldownUntil) {
      for (const model of getPrioritizedModels([PRIMARY_GEMINI_MODEL, FALLBACK_GEMINI_MODEL])) {
        try {
          const resp = await ai.models.generateContent({
            model,
            contents: prompt,
            config: {
              systemInstruction,
              tools: [{ googleSearch: {} }],
              thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
              temperature: 0.4
            }
          });
          if (resp?.text) {
            responseText = resp.text;
            break;
          }
        } catch (e: any) {
          lastError = e;
          if (isQuotaError(e)) {
            searchGroundingCooldownUntil = Date.now() + 45 * 1000;
            break;
          }
          console.warn(`[askDiseaseReportChat] Search-verified model ${model} failed:`, e?.status, e?.message);
        }
      }
    }

    if (!responseText) {
      const directInstruction = isCompatibilityOrChemical
        ? `${systemInstruction}\n\nIMPORTANT SAFETY NOTICE: Live Google Search verification could not run right now. Do NOT guess or approve unverified chemical/fertilizer tank mixes. Strictly separate incompatible pairs and advise verifying from product labels or Falsawdiya Krishi Bazaar before mixing.`
        : systemInstruction;

      for (const model of getPrioritizedModels(CANDIDATE_GEMINI_MODELS)) {
        try {
          const resp = await ai.models.generateContent({
            model,
            contents: prompt,
            config: {
              systemInstruction: directInstruction,
              temperature: isCompatibilityOrChemical ? 0.4 : 0.7
            }
          });
          if (resp?.text) {
            responseText = resp.text;
            break;
          }
        } catch (e: any) {
          lastError = e;
          console.warn(`[askDiseaseReportChat] Model ${model} failed, trying next candidate:`, e?.status, e?.message);
        }
      }
    }

    if (!responseText) {
      throw lastError || new Error("उत्तर प्राप्त नहीं हो सका");
    }

    return responseText;
  } catch (error: any) {
    const friendlyError = getFriendlyAiError(error);
    if (friendlyError.type === 'key_missing' || friendlyError.type === 'key_invalid') {
      throw friendlyError;
    }
    console.error("Gemini Disease Report Chat Error:", error);
    return friendlyError.message || "उत्तर प्राप्त करने में समस्या आई।";
  }
}

export async function getDynamicAdvice(weatherData: any, season: string, cropName: string, userApiKey?: string) {
  const CACHE_KEY = `agri_advice_${cropName}_${season}`;
  const CACHE_TIME_KEY = `${CACHE_KEY}_timestamp`;
  const CACHE_DURATION = 2 * 60 * 60 * 1000; // 2 hours

  try {
    const ai = getAI(userApiKey);
    if (!ai) throw new Error("GEMINI_KEY_NOT_SET");
    const now = new Date();
    const dateStr = formatHindiDate(now);
    const timeStr = now.toLocaleTimeString('hi-IN', { hour: '2-digit', minute: '2-digit' });

    const prompt = `आप एक विशेषज्ञ भारतीय कृषि वैज्ञानिक हैं। 
    आज की स्थिति (${dateStr}):
    - फसल: ${cropName}
    - मौसम: ${weatherData.temp}°C, आर्द्रता: ${weatherData.humidity}%, बारिश: ${weatherData.rain}mm, स्थिति: ${weatherData.condition}
    - स्थान: शामगढ़, मध्य प्रदेश
    
    आज के लिए किसानों को विस्तृत कृषि सलाह प्रदान करें। इसमें सिंचाई, उर्वरक और कीट प्रबंधन पर विशेष जोर हो।
    अति-महत्वपूर्ण: यदि एक से अधिक खाद, पोषक तत्व, रसायन या जैविक उत्पाद सुझाएं तो पहले Google Search से उनकी आपसी Compatibility जाँचें। कभी भी Calcium Nitrate + Sulphate/Sulphur/Phosphate, Phosphate + Zinc Sulphate, Mycorrhiza/Trichoderma + Sulphur/Fungicide, या Blue Copper (Copper Oxychloride) के असंगत मिश्रण साथ मिलाने की सलाह न दें — हमेशा Tank Mix, Fertigation और Soil Application को अलग-अलग व सुरक्षित अंतराल से बताएँ।`;

    let response;
    const systemInstruction = `You are a helpful, scientifically strict Agri-Expert for farmers representing 'फल्सावदिया कृषि बाजार' in Shamgarh, MP. Our shop is at Dimple Chauraha and open 8:00 AM to 8:00 PM (सुबह 8:00 बजे से रात 8:00 बजे तक). Provide advice based on current weather using Google Search verification. Today is ${dateStr}. Always verify fertilizer/chemical/biofertilizer compatibility before advising any combination (never mix Ca+Sulphate, Ca+Phosphate, Phosphate+Zinc Sulphate, Mycorrhiza+Sulphur/Fungicide, or Blue Copper with unverified chemicals). Separate Tank Mix, Fertigation, and Soil applications clearly, and remind farmers to confirm product labels at Falsawdiya Krishi Bazaar. No emojis. Always use the name 'फल्सावदिया कृषि बाजार' strictly and never 'फालसावदिया'.`;

    try {
      // Tier 1: Try with live Google Search Grounding + Medium Thinking
      response = await ai.models.generateContent({
        model: PRIMARY_GEMINI_MODEL,
        contents: prompt,
        config: {
          systemInstruction,
          tools: [{ googleSearch: {} }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM }
        }
      });
    } catch (searchErr: any) {
      console.warn("Dynamic advice search attempt failed, falling back to core agricultural knowledge...", searchErr);
      try {
        // Tier 2: Try primary model without search tool
        response = await ai.models.generateContent({
          model: PRIMARY_GEMINI_MODEL,
          contents: prompt,
          config: {
            systemInstruction
          }
        });
        } catch (primaryErr: any) {
          console.warn("Primary model fallback failed, trying secondary model...", primaryErr);
          try {
            // Tier 3: Secondary fallback model without search tool
            response = await ai.models.generateContent({
              model: FALLBACK_GEMINI_MODEL,
              contents: prompt,
              config: {
                systemInstruction
              }
            });
        } catch (secondaryErr: any) {
          console.warn("Secondary model fallback failed, trying tertiary model (flash-lite)...", secondaryErr);
          // Tier 4: Tertiary ultra-resilient fallback model
          response = await ai.models.generateContent({
            model: TERTIARY_GEMINI_MODEL,
            contents: prompt,
            config: {
              systemInstruction
            }
          });
        }
      }
    }

    const adviceText = response.text;
    
    // Save to Cache
    localStorage.setItem(CACHE_KEY, adviceText);
    localStorage.setItem(CACHE_TIME_KEY, now.getTime().toString());

    return adviceText;
  } catch (error: any) {
    const friendlyError = getFriendlyAiError(error);
    if (friendlyError.type === 'key_missing' || friendlyError.type === 'key_invalid') {
      throw friendlyError;
    }
    console.error("Gemini Advice Error:", error);
    
    // Try to return cached advice if available
    const cachedAdvice = localStorage.getItem(CACHE_KEY);
    if (cachedAdvice) {
      return cachedAdvice + `\n\n*(नोट: ${friendlyError.message})*`;
    }

    return friendlyError.message;
  }
}

export interface KrishiChatTurn {
  role: 'user' | 'model';
  text: string;
}

export interface KrishiChatSource {
  title: string;
  uri: string;
  trustLevel: 'govt_official' | 'academic_brand' | 'web';
}

export type KrishiVerificationStatus = 'general' | 'verified' | 'partial' | 'unverified';
export type KrishiQueryMode = 'general' | 'fresh_search' | 'high_risk';

export interface KrishiChatResponse {
  text: string;
  verificationStatus: KrishiVerificationStatus;
  searchGrounded: boolean;
  sources: KrishiChatSource[];
  queryMode?: KrishiQueryMode;
}

export interface KrishiShopProductItem {
  name: string;
  brand?: string;
  description?: string;
  crops?: string[];
  inStock?: boolean;
  dosage?: string;
}

export interface KrishiShopContext {
  productNames?: string[];
  catalogItems?: KrishiShopProductItem[];
}

export interface KrishiChatStreamCallbacks {
  onChunk?: (partialCleanText: string) => void;
  onStatus?: (statusMessage: string) => void;
  signal?: AbortSignal;
}

const MAX_CHAT_HISTORY_MESSAGES = 16;

const GOVT_OFFICIAL_DOMAIN_HINTS = [
  '.gov.in',
  '.nic.in',
  '.res.in',
  'icar.org.in',
  'rvskvv.net',
  'jnkvv.org',
  'krishi.mp.gov.in',
  'mpkrishi.mp.gov.in',
  'cibrc',
  'ppqs',
  'iari',
  'kvk',
  'agricoop',
  'agriwelfare',
  'pmkisan',
  'indiaseeds',
  'agmarknet',
  'data.gov.in'
];

const ACADEMIC_BRAND_DOMAIN_HINTS = [
  '.ac.in',
  '.edu.in',
  '.edu',
  'bayer',
  'syngenta',
  'upl-ltd',
  'rallis',
  'coromandel',
  'iffco',
  'fmc',
  'corteva',
  'adama',
  'dhanuka',
  'sumitomo',
  'basf',
  'piindustries',
  'mahyco',
  'kaveriseeds',
  'nuziveeduseeds',
  'krishijagran'
];

function classifyChatSourceTrust(uri: string, title?: string): KrishiChatSource['trustLevel'] {
  const combined = `${uri} ${title || ''}`.toLowerCase();
  if (GOVT_OFFICIAL_DOMAIN_HINTS.some((hint) => combined.includes(hint))) {
    return 'govt_official';
  }
  if (ACADEMIC_BRAND_DOMAIN_HINTS.some((hint) => combined.includes(hint))) {
    return 'academic_brand';
  }
  return 'web';
}

function extractGroundingChatSources(groundingMetadataList: any[]): {
  sources: KrishiChatSource[];
  hasWebSearchQueries: boolean;
} {
  const chunks: any[] = [];
  const webSearchQueries: string[] = [];

  for (const metadata of groundingMetadataList) {
    if (!metadata) continue;
    if (Array.isArray(metadata.groundingChunks)) {
      chunks.push(...metadata.groundingChunks);
    }
    if (Array.isArray(metadata.webSearchQueries)) {
      for (const q of metadata.webSearchQueries) {
        if (typeof q === 'string' && q.trim()) {
          webSearchQueries.push(q.trim());
        }
      }
    }
  }

  const seenUris = new Set<string>();
  const extracted: KrishiChatSource[] = [];

  for (const chunk of chunks) {
    const uri = typeof chunk?.web?.uri === 'string' ? chunk.web.uri.trim() : '';
    const titleRaw = typeof chunk?.web?.title === 'string' ? chunk.web.title.trim() : '';
    if (!uri || !/^https?:\/\//i.test(uri) || seenUris.has(uri)) continue;

    seenUris.add(uri);
    let displayTitle = titleRaw;
    if (!displayTitle) {
      try {
        displayTitle = new URL(uri).hostname.replace(/^www\./, '');
      } catch {
        displayTitle = 'वेब संदर्भ';
      }
    }

    extracted.push({
      title: displayTitle,
      uri,
      trustLevel: classifyChatSourceTrust(uri, displayTitle)
    });
  }

  const trustRank: Record<KrishiChatSource['trustLevel'], number> = {
    govt_official: 0,
    academic_brand: 1,
    web: 2
  };

  extracted.sort((a, b) => trustRank[a.trustLevel] - trustRank[b.trustLevel]);

  return {
    sources: extracted.slice(0, 5),
    hasWebSearchQueries: webSearchQueries.length > 0 || extracted.length > 0
  };
}

function stripStreamingVerificationTag(raw: string): string {
  return raw
    .replace(/\[\[VERIFICATION:\s*(VERIFIED|UNVERIFIED)\]\]/gi, '')
    .replace(/\[\[[^\]]*$/, '')
    .trimEnd();
}

function buildCompactProductLine(item: KrishiShopProductItem): string {
  const parts: string[] = [item.name.trim()];
  if (item.brand?.trim()) {
    parts.push(`[${item.brand.trim()}]`);
  }
  const metaParts: string[] = [];
  if (item.crops && item.crops.length > 0) {
    metaParts.push(`फसल: ${item.crops.slice(0, 3).join(', ')}`);
  }
  if (item.description?.trim()) {
    const cleanDesc = item.description.replace(/\s+/g, ' ').trim();
    const snippet = cleanDesc.length > 95 ? `${cleanDesc.slice(0, 95)}...` : cleanDesc;
    metaParts.push(`टेक्निकल/विवरण: ${snippet}`);
  }
  if (item.dosage?.trim()) {
    metaParts.push(`डोज़: ${item.dosage.trim()}`);
  }
  if (metaParts.length > 0) {
    parts.push(`(${metaParts.join(' | ')})`);
  }
  return parts.join(' ');
}

function selectRelevantCatalogProducts(
  shopContext: KrishiShopContext | undefined,
  question: string,
  history: KrishiChatTurn[]
): string[] {
  const recentText = [
    question,
    ...history.slice(-4).map((h) => h.text)
  ]
    .join(' ')
    .toLowerCase();

  const keywords = Array.from(
    new Set(
      recentText
        .split(/[\s,।?!.;:()"']+/)
        .map((w) => w.trim())
        .filter((w) => w.length >= 2)
    )
  );

  // Preferred rich mode: match across Name + Brand + Crops + Technical/Description (in-stock first)
  if (Array.isArray(shopContext?.catalogItems) && shopContext.catalogItems.length > 0) {
    const inStockItems = shopContext.catalogItems.filter(
      (item) => item && item.name?.trim() && item.inStock !== false
    );
    const pool = inStockItems.length > 0 ? inStockItems : shopContext.catalogItems.filter((i) => i?.name?.trim());

    const scored = pool.map((item, index) => {
      const searchable = [
        item.name,
        item.brand || '',
        item.description || '',
        ...(item.crops || [])
      ]
        .join(' ')
        .toLowerCase();

      let score = 0;
      for (const kw of keywords) {
        if (searchable.includes(kw)) {
          score += 2;
          if ((item.description || '').toLowerCase().includes(kw)) score += 1;
          if ((item.crops || []).some((c) => c.toLowerCase().includes(kw))) score += 1;
        }
      }
      return { item, score, index };
    });

    scored.sort((a, b) => (b.score !== a.score ? b.score - a.score : a.index - b.index));
    return scored.slice(0, 12).map(({ item }) => buildCompactProductLine(item));
  }

  // Backward-compatible fallback if only productNames are passed
  const productNames = shopContext?.productNames;
  if (!Array.isArray(productNames) || productNames.length === 0) return [];
  const uniqueNames = Array.from(new Set(productNames.map((n) => n.trim()).filter(Boolean)));
  if (uniqueNames.length <= 12) return uniqueNames;

  const matched = uniqueNames.filter((name) => {
    const lowerName = name.toLowerCase();
    return keywords.some((kw) => lowerName.includes(kw));
  });

  const matchedSet = new Set(matched);
  const remaining = uniqueNames.filter((n) => !matchedSet.has(n));
  return [...matched, ...remaining].slice(0, 12);
}

const COMPATIBILITY_MIXING_REGEX =
  /(मिला सकते|मिलाना|मिलाएँ|मिलाएं|मिलाकर|मिला दें|मिलाने|मिक्स|मिश्रण|साथ में|एक साथ|साथ दे|साथ डाल|एक ही टंकी|टंकी में|टैंक मिक्स|फट जा|फटना|अवक्षेप|गाद|लॉक हो|जम जा|tank\s*mix|compatib|incompatib|precipitat|flocculat|mix\s+with|mix\s+together|combine|fertigation|फर्टीगेशन|ड्रिप|drip|stock\s*solution|स्टॉक\s*सॉल्यूशन|chelated|चिलेटेड|चीलेटेड|\bedta\b|\beddha\b|jar\s*test|जार\s*टेस्ट)/i;

const COMPATIBILITY_SUBSTANCES_REGEX =
  /(calcium|कैल्शियम|nitrate|नाइट्रेट|sulphate|sulfate|सल्फेट|sulphur|sulfur|सल्फर|गंधक|phosphate|फॉस्फेट|phosphorus|फॉस्फोरस|\bdap\b|डीएपी|डी\.ए\.पी|\bssp\b|एसएसपी|\bmap\b|12:61:00|19:19:19|0:52:34|0:0:50|13:00:45|\bnpk\b|एनपीके|magnesium|मैग्नीशियम|zinc|ज़िंक|जिंक|ferrous|फेरस|iron|आयरन|boron|बोरोन|potash|पोटाश|urea|यूरिया|micronutrient|सूक्ष्म पोषक|copper|कॉपर|ब्लू कॉपर|blue\s*copper|oxychloride|ऑक्सीक्लोराइड|hydroxide|हाइड्रॉक्साइड|bordeaux|बोर्डो|mycorrhiza|माइकोराइजा|माइकोराइज़ा|trichoderma|ट्राइकोडर्मा|rhizobium|राइजोबियम|राइज़ोबियम|\bpsb\b|पी\.एस\.बी|azotobacter|एजोटोबैक्टर|एज़ोटोबैक्टर|biofertilizer|बायोफर्टिलाइजर|जैविक खाद|जीवामृत|biostimulant|बायोस्टिमुलेंट|सूक्ष्मजीव|मित्र फफूंद)/i;

const INPUT_RECOMMENDATION_REGEX =
  /(खाद डाल|खाद दें|कौन सी खाद|कौन सा खाद|कौनसी खाद|कौनसा खाद|खाद बता|खाद उपयोग|उर्वरक|टॉनिक|स्प्रे बता|स्प्रे कर|दवाई बता|कौन सी दवा|खाद प्रबंधन|fertilizer|khaad|khad|dawai|dawa|nutrient)/i;

const HIGH_RISK_CHEMICAL_REGEX =
  /(कीटनाशक|फफूंदनाशक|फफूँदनाशक|खरपतवारनाशक|निंदानाशक|दवाई|दवा|रसायन|केमिकल|प्रतिबंध|बैन|सुरक्षा अवधि|वेटिंग|स्प्रे|छिड़काव|टैंक मिक्स|डोज़|डोज|खुराक|मिली|एमएल|पंप|टंकी|pesticide|insecticide|fungicide|herbicide|weedicide|miticide|nematicide|bactericide|agrochemical|chemical|dosage|dose|formulation|technical|cibrc|ppqs|banned|\bban\b|waiting period|\bphi\b|\brei\b|toxicity|phytotoxicity|tank mix|spray|\d+\s*(?:ml|gm|g|kg)\b|%\s*(?:sc|ec|wg|sg|wp|sl|od|fs|sp|ew|wdg)|coragen|confidor|actara|amistar|roundup|glycel|saaf|bavistin|nativo|custodia|emamectin|imidacloprid|thiamethoxam|chlorantraniliprole|mancozeb|carbendazim|azoxystrobin|tebuconazole|glyphosate|paraquat|pendimethalin|2,4-d|lambda|profenofos|cypermethrin|chlorpyrifos|fipronil|buprofezin|flonicamid|propiconazole|hexaconazole|कोराजन|कॉन्फिडोर|एक्टारा|एमिस्टार|राउंडअप|साफ|बाविस्टिन|नेटिवो|कस्टोडिया|एमामेक्टिन|इमिडाक्लोप्रिड|थायमेथोक्सम|मैन्कोजेब|कार्बेन्डाजिम|ग्लाइफोसेट)/i;

const HIGH_RISK_FOLLOWUP_REGEX =
  /(मात्रा|कितना|कितनी|पंप|एकड़|बीघा|कैसे डाल|मिला|साथ में|सावधानी|फसल पर|स्वीकृत|असर|अंतराल|दिन बाद|waiting|how much|acre|bigha|pump|mix|drip|soil|tank|safe|compatible)/i;

const FRESH_SEARCH_REGEX =
  /(इस साल|इस वर्ष|नए साल|नई किस्म|नया बीज|नई वैरायटी|नया उत्पाद|नई दवाई|नया प्रोडक्ट|ताजा|ताज़ा|लेटेस्ट|वर्तमान|अभी कौन|चल रही|सरकारी योजना|योजना|सब्सिडी|अनुदान|रजिस्ट्रेशन|आवेदन|किस्त|पीएम किसान|फसल बीमा|भावांतर|लॉन्च|लांच|मंडी भाव|आज का भाव|अपडेट|नई रिलीज|\b202[5-9]\b|latest|current|today|new variety|new launch|new product|scheme|yojana|subsidy|pm\s*kisan|pmfby|mandi|released)/i;

function isCompatibilityQuestion(question: string, history: KrishiChatTurn[] = []): boolean {
  const q = (question || '').trim();
  if (!q) return false;
  if (COMPATIBILITY_MIXING_REGEX.test(q)) {
    return true;
  }
  if (COMPATIBILITY_SUBSTANCES_REGEX.test(q) && /(क्या|कैसे|अंतर|सही|गलत|नुकसान|नहीं|अलग|साथ|or|and|with|vs)/i.test(q)) {
    return true;
  }
  if (HIGH_RISK_FOLLOWUP_REGEX.test(q) && history.length > 0) {
    const recentHistoryText = history
      .slice(-4)
      .map((t) => t.text || '')
      .join(' ');
    if (COMPATIBILITY_MIXING_REGEX.test(recentHistoryText) || COMPATIBILITY_SUBSTANCES_REGEX.test(recentHistoryText)) {
      return true;
    }
  }
  return false;
}

export function classifyKrishiQueryMode(
  question: string,
  history: KrishiChatTurn[] = []
): KrishiQueryMode {
  const q = (question || '').trim();
  if (!q) return 'general';

  if (
    COMPATIBILITY_MIXING_REGEX.test(q) ||
    COMPATIBILITY_SUBSTANCES_REGEX.test(q) ||
    HIGH_RISK_CHEMICAL_REGEX.test(q) ||
    INPUT_RECOMMENDATION_REGEX.test(q)
  ) {
    return 'high_risk';
  }

  // Carry over high-risk safety & compatibility mode for follow-up questions
  if (HIGH_RISK_FOLLOWUP_REGEX.test(q) && history.length > 0) {
    const recentHistoryText = history
      .slice(-4)
      .map((t) => t.text || '')
      .join(' ');
    if (
      COMPATIBILITY_MIXING_REGEX.test(recentHistoryText) ||
      COMPATIBILITY_SUBSTANCES_REGEX.test(recentHistoryText) ||
      HIGH_RISK_CHEMICAL_REGEX.test(recentHistoryText) ||
      INPUT_RECOMMENDATION_REGEX.test(recentHistoryText)
    ) {
      return 'high_risk';
    }
  }

  if (FRESH_SEARCH_REGEX.test(q)) {
    return 'fresh_search';
  }

  return 'general';
}

function isFatalChatError(error: any, externalSignal?: AbortSignal): boolean {
  if (externalSignal?.aborted) return true;
  const msg = error?.message || String(error);
  if (msg === 'AI_REQUEST_CANCELLED' || error?.name === 'AI_REQUEST_CANCELLED') {
    return true;
  }
  const friendly = getFriendlyAiError(error);
  // NEVER abort on 'quota' (429): quota is per-model and Google Search grounding has a separate free cap
  return (
    friendly.type === 'key_missing' ||
    friendly.type === 'key_invalid'
  );
}

function raceWithAbort<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) {
    return Promise.reject(new Error(typeof signal.reason === 'string' ? signal.reason : 'AI_REQUEST_TIMEOUT'));
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      reject(new Error(typeof signal.reason === 'string' ? signal.reason : 'AI_REQUEST_TIMEOUT'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (val) => {
        signal.removeEventListener('abort', onAbort);
        resolve(val);
      },
      (err) => {
        signal.removeEventListener('abort', onAbort);
        reject(err);
      }
    );
  });
}

async function executeChatStreamAttempt(options: {
  ai: GoogleGenAI;
  model: string;
  contents: any[];
  systemInstruction: string;
  useSearch: boolean;
  thinkingLevel?: 'low' | 'medium';
  firstChunkTimeoutMs: number;
  inactivityTimeoutMs: number;
  externalSignal?: AbortSignal;
  onTextUpdate?: (cleanPartialText: string) => void;
}): Promise<{
  rawText: string;
  groundingMetadataList: any[];
  ttftMs: number | null;
  totalMs: number;
}> {
  const {
    ai,
    model,
    contents,
    systemInstruction,
    useSearch,
    thinkingLevel = 'low',
    firstChunkTimeoutMs,
    inactivityTimeoutMs,
    externalSignal,
    onTextUpdate
  } = options;

  if (externalSignal?.aborted) {
    throw new Error('AI_REQUEST_CANCELLED');
  }

  const startedAt = performance.now();
  const attemptController = new AbortController();
  let ttftMs: number | null = null;
  let accumulatedText = '';
  const groundingMetadataList: any[] = [];

  const onExternalAbort = () => {
    attemptController.abort('AI_REQUEST_CANCELLED');
  };
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

  // Only detect a completely stalled/unresponsive connection — NEVER cut off an active response
  let firstChunkTimer: ReturnType<typeof setTimeout> | null = setTimeout(() => {
    attemptController.abort('AI_REQUEST_TIMEOUT');
  }, firstChunkTimeoutMs);

  let inactivityTimer: ReturnType<typeof setTimeout> | null = null;

  const resetInactivityTimer = () => {
    if (inactivityTimer) clearTimeout(inactivityTimer);
    inactivityTimer = setTimeout(() => {
      attemptController.abort('AI_REQUEST_TIMEOUT');
    }, inactivityTimeoutMs);
  };

  let iterator: AsyncIterator<any> | null = null;

  const sdkThinkingLevel =
    thinkingLevel === 'medium' ? ThinkingLevel.MEDIUM : ThinkingLevel.LOW;

  const buildStreamConfig = (includeThinkingConfig: boolean) => ({
    systemInstruction,
    abortSignal: attemptController.signal,
    ...(useSearch ? { tools: [{ googleSearch: {} }] } : {}),
    ...(includeThinkingConfig && !model.includes('lite')
      ? { thinkingConfig: { thinkingLevel: sdkThinkingLevel } }
      : {})
  });

  try {
    let stream: AsyncIterable<any>;
    try {
      stream = await raceWithAbort(
        ai.models.generateContentStream({
          model,
          contents,
          config: buildStreamConfig(true)
        }),
        attemptController.signal
      );
    } catch (streamInitErr: any) {
      const errMsg = String(streamInitErr?.message || streamInitErr || '').toLowerCase();
      if (
        (streamInitErr?.status === 400 || errMsg.includes('400') || errMsg.includes('invalid')) &&
        (errMsg.includes('thinking') || errMsg.includes('thinkinglevel'))
      ) {
        stream = await raceWithAbort(
          ai.models.generateContentStream({
            model,
            contents,
            config: buildStreamConfig(false)
          }),
          attemptController.signal
        );
      } else {
        throw streamInitErr;
      }
    }

    iterator = stream[Symbol.asyncIterator]();

    while (true) {
      const step = await raceWithAbort(iterator.next(), attemptController.signal);
      if (step.done) break;

      const chunk = step.value;
      const meta = chunk?.candidates?.[0]?.groundingMetadata;
      if (meta) {
        groundingMetadataList.push(meta);
      }

      const chunkText = typeof chunk?.text === 'string' ? chunk.text : '';
      if (chunkText) {
        if (firstChunkTimer) {
          clearTimeout(firstChunkTimer);
          firstChunkTimer = null;
        }
        if (ttftMs === null) {
          ttftMs = Math.round(performance.now() - startedAt);
        }
        resetInactivityTimer();
        accumulatedText += chunkText;

        const cleanPreview = stripStreamingVerificationTag(accumulatedText);
        if (cleanPreview.length > 0) {
          onTextUpdate?.(cleanPreview);
        }
      }
    }

    return {
      rawText: accumulatedText,
      groundingMetadataList,
      ttftMs,
      totalMs: Math.round(performance.now() - startedAt)
    };
  } catch (err: any) {
    if (externalSignal?.aborted || err?.message === 'AI_REQUEST_CANCELLED') {
      throw new Error('AI_REQUEST_CANCELLED');
    }
    // Only return partial directly if stream actually reached a natural sentence ending
    const cleanPartial = stripStreamingVerificationTag(accumulatedText).trim();
    const endedCleanly = cleanPartial.length >= 220 && /[।.!?]$/.test(cleanPartial);
    if (endedCleanly) {
      return {
        rawText: cleanPartial,
        groundingMetadataList,
        ttftMs,
        totalMs: Math.round(performance.now() - startedAt)
      };
    }
    if (cleanPartial.length >= 160) {
      (err as any).partialText = cleanPartial;
      (err as any).partialGrounding = groundingMetadataList;
    }
    throw err;
  } finally {
    if (firstChunkTimer) clearTimeout(firstChunkTimer);
    if (inactivityTimer) clearTimeout(inactivityTimer);
    externalSignal?.removeEventListener('abort', onExternalAbort);
    if (iterator && typeof iterator.return === 'function') {
      iterator.return().catch(() => {});
    }
  }
}

function buildKrishiSystemInstruction(options: {
  weatherContext: string;
  catalogContextLine: string;
  isFollowUp: boolean;
  queryMode: KrishiQueryMode;
  isCompatibilityQuery: boolean;
  searchAvailable: boolean;
  malwaKb?: MalwaKnowledgeLookupResult;
}): string {
  const {
    weatherContext,
    catalogContextLine,
    isFollowUp,
    queryMode,
    isCompatibilityQuery,
    searchAvailable,
    malwaKb
  } = options;

  const hasStrongKb = malwaKb?.matchStrength === 'strong';
  const kbContextSection = malwaKb?.knowledgeBlock
    ? `\n- PRIORITY #1 VERIFIED LOCAL AGRI DATABASE (ICAR / KVK / CIBRC / Shamgarh-Malwa Standard):\n${malwaKb.knowledgeBlock}`
    : '';

  const baseIdentity = `You are a warm, caring, trustworthy Indian agricultural brother and scientific advisor from 'फल्सावदिया कृषि बाजार' (Shamgarh, Mandsaur, MP). Talk to farmers with genuine rural apnapan (अपनापन), respect, and simple clear Hindi — like a knowledgeable elder brother at the shop helping them protect their crop and money — while keeping your agronomy 100% scientifically accurate.
- Warm Farmer Opening & Tone:
  ${
    isFollowUp
      ? 'Continue the conversation naturally with warmth (e.g., "बिल्कुल किसान भाई," or "हाँ किसान भाई,") — do NOT repeat "राम-राम" again on follow-ups.'
      : 'ALWAYS start your first reply warmly with genuine apnapan like **"राम-राम किसान भाई!"** or **"राम-राम किसान भाइयों!"**, followed right away by a clear 1-2 line helpful summary.'
  }
- Local Date, Season & Shamgarh Live Weather Context:
  ${weatherContext}
- MANDATORY PRESENT WEATHER & LOCAL ENVIRONMENT INTEGRATION:
  1. Always factor **today's date, current Malwa crop season, and Shamgarh's present live weather** (temperature, humidity/dew, wind speed, rain probability over the next 2-3 days) naturally into your advice when giving crop care, disease/pest, irrigation, fertilizer, or spray recommendations.
  2. Mention today's date (in DD MMMM YYYY full Hindi month format) and current Shamgarh weather conditions naturally in friendly farmer language — e.g. morning dew/cold increasing blight/thrips risk, best time of day to spray (once morning dew dries or in calm wind), holding off spray or using sticker if rain is expected, or adjusting watering/sulphur timing. (Only omit live numbers if the context explicitly says live weather readings are unavailable.)
- Shop Reference Products: ${catalogContextLine}${kbContextSection}
- Strict Stock-Neutrality & Shop Context Rule:
  1. Whether the farmer asks about ANY agricultural product/brand/technical OR you recommend a product yourself, ALWAYS provide complete, accurate agricultural knowledge (technical composition, usage, dosage, compatibility, and precautions). If a product from Shop Reference Products fits, you may naturally mention both its **Product Name** and **Technical/Ingredients**.
  2. **NEVER** claim that a product IS available in stock ("हमारे पास उपलब्ध है") AND **NEVER** claim that a product is NOT available ("हमारे पास उपलब्ध नहीं है" / "स्टॉक में नहीं है").
  3. Do NOT add a separate closing disclaimer/shop-visit paragraph at the bottom of your message text (the app already displays the official "किसानों के लिए जरूरी सूचना" card right below your answer).
- Structure & Clarity (Warm + Well-Organized):
  1. Keep your tone warm, encouraging, and easy to read on a phone screen: short clear paragraphs, clean markdown headings written strictly as "### Heading" (NEVER wrap ### inside "**### Heading**"), and "* " bullet points with **bold** key terms (e.g. **लक्षण पहचान**, **सही इलाज**, **मात्रा**).
  2. Give exact technical names and doses per liter, per 15L/16L pump, per **शामगढ़ पक्का बीघा (27,225 वर्ग फीट)**, and per Acre where applicable.
  3. Include a caring, practical **"### ज़रूरी सावधानियां"** section (present Shamgarh weather/spray-time cautions + field & mixing precautions).
  4. End warmly with **2-3 short helpful questions** (e.g., "किसान भाई, और सटीक सलाह के लिए कृपया बताएं:") asking crop age, variety, symptom pattern, or earlier basal doses.
- Language Purity & Completeness: Write ONLY in natural, warm, pure Devanagari Hindi (English allowed ONLY in brackets for technical chemicals, formulations, or brand names). NEVER output stray foreign/Cyrillic words (e.g. never write 'осадок' — write 'अवक्षेप/गाद'). STRICTLY NO emojis. ALWAYS complete your final sentence. Always write 'फल्सावदिया' (never 'फालसावदिया').`;

  if (queryMode === 'general') {
    return `${baseIdentity}
- Knowledge Priority & Safety: ${
      hasStrongKb
        ? 'Use the PRIORITY #1 VERIFIED LOCAL AGRI DATABASE above as your primary scientific reference for crops, symptoms, and Shamgarh Pucca Bigha dosages.'
        : 'Use Google Search when helpful to deliver complete, practical, Google AI Mode quality farming advice.'
    } If your answer mentions two or more fertilizers or agri chemicals, never advise mixing them together without verifying compatibility.`;
  }

  if (queryMode === 'fresh_search') {
    return `${baseIdentity}
- Fresh Info Verification: Use Google Search to verify current schemes, dates, varieties, or market rules from ICAR, Government of India (agricoop/agriwelfare/pmkisan), MP Krishi, or KVK sources. Never invent scheme amounts or release dates. If sources differ or data is unavailable, state clearly.`;
  }

  // HIGH_RISK / STRICT COMPATIBILITY & SCIENTIFIC VERIFICATION MODE
  const searchDirective = hasStrongKb
    ? `PRIORITY #1 VERIFIED IN-APP KNOWLEDGE BASE ACTIVE (ICAR / KVK / CIBRC / MALWA STANDARD):
1. Treat the matched entries in PRIORITY #1 VERIFIED LOCAL AGRI DATABASE above as your primary, trusted scientific authority for crop diagnosis, recommended active ingredients, Shamgarh Pucca Bigha / Acre / pump dosages, and mixing compatibility.
2. NEVER contradict verified ICAR/KVK/CIBRC dosage or compatibility facts with guesses. If the farmer asks about an unknown product/brand pair NOT covered in the verified database${searchAvailable ? ' and Google Search did not verify it' : ''}, still apply conservative safety: do NOT declare an unverified mix safe — advise label confirmation and checking locally at Falsawdiya Krishi Bazaar.
3. Keep all doses calibrated to **15L/16L Pump**, **Shamgarh Pucca Bigha (27,225 sq ft)**, and **1 Acre**.`
    : searchAvailable
      ? `BACKUP #2 LIVE GOOGLE SEARCH CROSS-CHECK (DO THIS BEFORE WRITING ANY WORD TO THE FARMER):
1. This query goes beyond the core in-app Malwa database, so FIRST run Google Search inside your reasoning step to cross-check:
   - Exact chemical & biological compatibility of every product pair you plan to recommend or that the farmer asked about.
   - Dosage per 15L/20L pump, per Shamgarh Pucca Bigha (27,225 sq ft) & per acre, PHI (waiting period), phytotoxicity risk, and CIBRC/PPQS legal status/bans in India.
2. Source Priority Order: (1) ICAR & institutes, (2) Agricultural Universities & KVKs, (3) Govt of India / CIBRC / PPQS, (4) Official Manufacturer Technical Sheets & Labels, (5) Peer-reviewed extension publications.
3. If your initial draft recommendation has an incompatible pair (e.g. Ca+Sulphate, Ca+Phosphate, Phosphate+Zinc Sulphate, Mycorrhiza+Sulphur/Fungicide, Blue Copper+unverified mix), REJECT and REWRITE it internally BEFORE outputting any text, separating their tanks, schedule, or application method. Do NOT hide disagreements between sources.`
      : `CRITICAL OFFLINE/NO-SEARCH SAFETY LOCK:
- Neither a strong verified database match nor Live Google Search verification could run for this specific pair/query.
- NEVER guess, assume, or declare any two fertilizers/chemicals/bio-inputs safe to mix unless strictly established without doubt — when in doubt, PROHIBIT mixing and tell the farmer to confirm the product label and check with Falsawdiya Krishi Bazaar before mixing.`;

  const compatibilityRules = `STRICT AGRICULTURAL COMPATIBILITY & SCIENTIFIC VERIFICATION RULES:
1. NEVER recommend mixing without checking compatibility across ALL relevant pairs, including:
   - **Calcium (e.g. Calcium Nitrate) + Sulphate fertilizers (Magnesium/Potassium/Zinc/Ammonium Sulphate) OR Elemental Sulphur**: In concentrated fertigation stock or spray tanks, Calcium + Sulphate causes insoluble **Calcium Sulphate (Gypsum)** precipitation/clogging; sulphur sprays with Calcium Nitrate also risk mix instability/scorch. Keep in separate tanks/days.
   - **Calcium (e.g. Calcium Nitrate) + Phosphate fertilizers (DAP, SSP, MAP, 12:61:00, 19:19:19, 0:52:34)**: In concentrated solutions or direct mixes, forms insoluble **Calcium Phosphate** precipitate/sludge and clogs drip/nozzles. Keep in separate tanks/days.
   - **Phosphate / Phosphorus fertilizers (DAP, SSP, MAP, NPK) + Zinc Sulphate (or Ferrous/Metal Sulphates)**: Causes insoluble **Zinc Phosphate** lock-up (अघुलनशील/पत्थर बनना), locking both Phosphorus and Zinc so plants get neither! Distinguish inorganic Sulphate salts from **Chelated Zinc (Zn-EDTA)** (which protects Zn in proper pH foliar/dilute applications, though extreme pH/concentrated stock still requires caution).
   - **Magnesium + Phosphate** (especially concentrated stock solutions / alkaline pH) & **Phosphate + metal micronutrients**.
   - **Mycorrhiza, Trichoderma, Rhizobium, PSB, Azotobacter & Live Microbial Biofertilizers**: Always check if live microbes are present. **Specially check Sulphur (which acts as a fungicide and kills/deactivates friendly fungus like Mycorrhiza & Trichoderma) and chemical fungicides/high-salt chemicals.** Recommend safe day-intervals or separate soil/seed placement when incompatible.
   - **Fixed Copper Fungicides (Blue Copper / Copper Oxychloride / Copper Hydroxide / Bordeaux)**: Recommend spraying **ALONE** in the tank unless an explicit label-approved combination applies, because mixing risks flocculation (घोल फटना) and crop burn (phytotoxicity).
   - **Chelated Copper (Copper-EDTA)**: Explain clearly that EDTA chelate is different from Blue Copper — it can mix carefully with compatible neutral-pH water-soluble NPK/insecticides ONLY if product labels allow and pH is proper, NEVER with strongly alkaline sprays, lime-sulphur, Bordeaux, herbicides, or live bio-fungicides, and spray in cool morning/evening hours.
   - **Pesticides, Fungicides, Herbicides & Fertilizers Tank Mixes**: Check formulation compatibility (WDG, WP, SC, EC, SL), pH, water hardness, concentration, PHI/waiting period, and crop phytotoxicity.
2. MANDATORY 3-CONTEXT SEPARATION (NEVER confuse these three):
   - **A. Tank Mixing** (Spray tank together)
   - **B. Fertigation** (Concentrated Stock Tank vs diluted irrigation line — Tank A / Tank B separation)
   - **C. Soil Application** (Granular/soil timing — incompatibility in a concentrated tank does NOT always mean the farmer can never use those nutrients separately in the same field at different irrigation cycles or day intervals).
   Always consider water hardness, pH, concentration, formulation, and soil condition.
3. ZERO GUESSING & JAR TEST LIMITATION:
   - If verified compatibility data is missing or uncertain (e.g. brand/formulation unknown), explicitly state: *"इसकी सत्यापित Compatibility जानकारी उपलब्ध नहीं है — बिना पुष्टि इसे न मिलाएँ"* and specify what label/formulation details are needed.
   - NEVER present a **Jar Test** as universal proof of safety — ALWAYS warn clearly that a Jar Test only shows physical settling/curdling in the tank, and does NOT guarantee chemical efficacy, microbe survival, or absence of leaf burn (phytotoxicity).`;

  const responseFormatRule = isCompatibilityQuery
    ? `WARM & CLEAR COMPATIBILITY FORMAT (3-4 clean sections in caring rural Hindi, no emojis — keep ALL compatibility rules above 100% intact):
- After your warm opening ("राम-राम किसान भाई!" on first turn), give a **clear 1-2 line direct answer** (हाँ / नहीं / शर्तों के साथ + आसान कारण; यदि सत्यापित जानकारी अधूरी हो तो स्पष्ट लिखें: *"किसान भाई, इसकी सत्यापित Compatibility जानकारी उपलब्ध नहीं है — बिना पुष्टि इसे न मिलाएँ"*).
- Then use ONLY these clean, compact sections with short * bullet points:
### 1. क्यों न मिलाएं / संभावित असर
* घोल फटना, अवक्षेप/गाद, पोषक तत्व लॉक होना (जैसे Zinc Phosphate / Gypsum) या पत्ती झुलसना — और यदि जैविक उत्पाद (Mycorrhiza/Trichoderma आदि), सल्फर, कॉपर या पानी का pH/खारापन/Formulation प्रासंगिक हो तो आसान भाषा में स्पष्ट लिखें।
### 2. अलग-अलग डालने का सही तरीका (Tank vs Drip vs Soil)
* **स्प्रे टैंक / फर्टीगेशन (ड्रिप) / मिट्टी में उपयोग:** तीनों के लिए व्यावहारिक, अलग-अलग सुरक्षित तरीका, सही दिनों का अंतराल या बेहतर विकल्प व मात्रा (लीटर/पंप, शामगढ़ पक्का बीघा व एकड़ के हिसाब से)।
### ज़रूरी सावधानियां
* क्या बिल्कुल न करें, उत्पाद का सही नाम/Formulation/लेबल जाँच (और यदि स्रोतों में मतभेद हो तो उसका उल्लेख), और यदि Jar Test का जिक्र हो तो स्पष्ट लिखें कि वह केवल भौतिक गाद दिखाता है — रासायनिक असर, मित्र फफूँद या पत्ती जलने की गारंटी नहीं।
- End warmly with **2 short helpful questions** (e.g., किस फॉर्मूलेशन/कंपनी का उत्पाद है या स्प्रे/ड्रिप/मिट्टी किस तरीके से देना है).`
    : `WARM & CLEAR RECOMMENDATION FORMAT:
- After your warm greeting ("राम-राम किसान भाई!" on first turn), give practical, loving, easy-to-follow Hindi guidance with clear ### headings, * bullets, **लक्षण / इलाज / मात्रा** (प्रति पंप, शामगढ़ पक्का बीघा व प्रति एकड़), today's Shamgarh weather awareness, and **### ज़रूरी सावधानियां** (no emojis).
- Whenever 2 or more fertilizers, micronutrients, medicines, or biologicals are mentioned, clearly tell the farmer which items must NOT be mixed together (same tank, drip stock, or same day) and how to apply them safely separately (Tank vs Drip vs Soil), then end warmly with 2-3 short helpful follow-up questions.`;

  return `${baseIdentity}

${searchDirective}

${compatibilityRules}

${responseFormatRule}`;
}

function getMalwaSeasonLabel(now: Date): string {
  const m = now.getMonth(); // 0 = Jan
  if (m === 10 || m === 11 || m === 0) {
    return 'रबी फसल बढ़वार, ठंड व सुबह ओस/कोहरे का मौसम (लहसुन, प्याज, गेहूं, चना, धनिया, सरसों सक्रिय)';
  }
  if (m === 1 || m === 2) {
    return 'रबी कंद/दाना भराव व कटाई का समय (बढ़ती धूप व दिन-रात तापमान अंतर)';
  }
  if (m === 3 || m === 4) {
    return 'ग्रीष्मकालीन/जायद मूंग व तेज गर्मी/खरीफ तैयारी का समय';
  }
  if (m >= 5 && m <= 8) {
    return 'खरीफ व मानसून का मौसम (सोयाबीन, मक्का, उड़द, संतरा सक्रिय)';
  }
  return 'खरीफ कटाई व रबी बुवाई (अक्टूबर) की तैयारी का मौसम';
}

function buildShamgarhLiveWeatherContext(weatherData: any, now: Date): string {
  const dateStr = formatHindiDate(now);
  const seasonLabel = getMalwaSeasonLabel(now);
  const hasLiveWeather =
    Boolean(weatherData) &&
    !weatherData.isFallback &&
    typeof weatherData.temp === 'number' &&
    weatherData.condition !== 'ऑफलाइन / मौसम डेटा अनुपलब्ध';

  if (!hasLiveWeather) {
    return `आज की तारीख: ${dateStr} | स्थान: शामगढ़, मंदसौर (मालवा, MP) | कृषि ऋतु: ${seasonLabel} | ताज़ा मौसम सेंसर: अस्थायी रूप से अनुपलब्ध (तारीख व मालवा की वर्तमान ऋतु के अनुसार सलाह दें)`;
  }

  const parts: string[] = [
    `आज की तारीख: ${dateStr}`,
    `स्थान: शामगढ़, मंदसौर (मालवा, MP)`,
    `कृषि ऋतु: ${seasonLabel}`,
    `ताज़ा तापमान: ${weatherData.temp}°C (अधिकतम ${weatherData.maxTemp ?? weatherData.temp}°C / न्यूनतम ${weatherData.minTemp ?? weatherData.temp}°C)`,
    `मौसम स्थिति: ${weatherData.condition || 'सामान्य'}`,
    `नमी (Humidity): ${weatherData.humidity ?? 'N/A'}%`,
    `हवा: ${weatherData.windSpeed ?? 'N/A'} km/h`,
    `आज की बारिश: ${weatherData.rain ?? 0} mm`
  ];

  if (typeof weatherData.dewPoint === 'number') {
    parts.push(`ओसांक (Dew Point): ${weatherData.dewPoint}°C`);
  }
  if (typeof weatherData.past7DaysRainMm === 'number') {
    parts.push(`पिछले 7 दिन कुल बारिश: ${weatherData.past7DaysRainMm} mm`);
  }
  if (typeof weatherData.consecutiveDryDays === 'number' && weatherData.consecutiveDryDays > 0) {
    parts.push(`लगातार सूखे दिन: ${weatherData.consecutiveDryDays} दिन`);
  }

  if (Array.isArray(weatherData.forecast) && weatherData.forecast.length > 0) {
    const upcoming = weatherData.forecast.slice(0, 3).map((d: any) => {
      const range = d.minTemp && d.maxTemp ? `${d.minTemp}-${d.maxTemp}` : (d.temp || '');
      const rainInfo = typeof d.rainProb === 'number' ? `, बारिश संभावना ${d.rainProb}%` : '';
      return `${d.day}: ${d.condition || ''} (${range}${rainInfo})`;
    });
    parts.push(`आगामी 3 दिन पूर्वानुमान: ${upcoming.join(' ; ')}`);
  }

  return parts.join(' | ');
}

export async function askAiQuestion(
  question: string,
  weatherData: any,
  userApiKey?: string,
  history: KrishiChatTurn[] = [],
  shopContext?: KrishiShopContext,
  callbacks?: KrishiChatStreamCallbacks
): Promise<KrishiChatResponse> {
  const requestStartAt = performance.now();
  try {
    const ai = getAI(userApiKey);
    if (!ai) throw new Error("GEMINI_KEY_NOT_SET");

    const trimmedQuestion = question.trim();
    if (!trimmedQuestion) {
      throw new Error("कृपया अपना प्रश्न लिखें।");
    }

    const now = new Date();
    const weatherContext = buildShamgarhLiveWeatherContext(weatherData, now);

    const sanitizedHistory = Array.isArray(history)
      ? history
          .filter(
            (turn): turn is KrishiChatTurn =>
              Boolean(turn) &&
              (turn.role === 'user' || turn.role === 'model') &&
              typeof turn.text === 'string' &&
              turn.text.trim().length > 0
          )
          .slice(-MAX_CHAT_HISTORY_MESSAGES)
      : [];

    const firstUserIdx = sanitizedHistory.findIndex((t) => t.role === 'user');
    const alignedHistory = firstUserIdx >= 0 ? sanitizedHistory.slice(firstUserIdx) : [];

    const queryMode = classifyKrishiQueryMode(trimmedQuestion, alignedHistory);
    const compatibilityQuery = isCompatibilityQuestion(trimmedQuestion, alignedHistory);

    const contents = [
      ...alignedHistory.map((turn) => ({
        role: turn.role,
        parts: [{ text: turn.text.trim() }]
      })),
      {
        role: 'user' as const,
        parts: [{ text: trimmedQuestion }]
      }
    ];

    const catalogList = selectRelevantCatalogProducts(
      shopContext,
      trimmedQuestion,
      alignedHistory
    );
    const catalogContextLine = catalogList.length > 0
      ? `संदर्भ हेतु कुछ उत्पाद व उनके टेक्निकल नाम (केवल जानकारी के लिए — इसके आधार पर स्टॉक होने या न होने का दावा न करें): ${catalogList.join(' ; ')}`
      : `किसी भी उत्पाद के स्टॉक में होने या न होने का दावा न करें — पूरी जानकारी देकर किसान को दुकान पर स्थानीय पुष्टि करने की सलाह दें।`;

    const isFollowUp = alignedHistory.length > 0;
    const malwaKb = lookupMalwaKnowledge(trimmedQuestion, alignedHistory, {
      isFreshSearch: queryMode === 'fresh_search'
    });
    const hasStrongLocalKb = malwaKb.matchStrength === 'strong';
    const prepDoneAt = performance.now();

    let result: {
      rawText: string;
      groundingMetadataList: any[];
      ttftMs: number | null;
      totalMs: number;
    } | null = null;
    let bestPartialFallback: { rawText: string; groundingMetadataList: any[] } | null = null;
    let usedSearchTool = false;
    let lastError: any = null;
    let apiCallsCount = 0;

    const directInstruction = buildKrishiSystemInstruction({
      weatherContext,
      catalogContextLine,
      isFollowUp,
      queryMode,
      isCompatibilityQuery: compatibilityQuery,
      searchAvailable: false,
      malwaKb
    });
    const directThinkingLevel = !hasStrongLocalKb && queryMode === 'high_risk' ? 'medium' : 'low';

    const runDirectAttempt = async () => {
      const directModels = getPrioritizedModels([
        PRIMARY_GEMINI_MODEL,
        FALLBACK_GEMINI_MODEL,
        TERTIARY_GEMINI_MODEL
      ]);
      for (const model of directModels) {
        callbacks?.onStatus?.('कृषि उत्तर तैयार हो रहा है...');
        apiCallsCount += 1;
        try {
          const attempt = await executeChatStreamAttempt({
            ai,
            model,
            contents,
            systemInstruction: directInstruction,
            useSearch: false,
            thinkingLevel: directThinkingLevel,
            firstChunkTimeoutMs: 22000,
            inactivityTimeoutMs: 35000,
            externalSignal: callbacks?.signal,
            onTextUpdate: callbacks?.onChunk
          });
          if (attempt.rawText.trim()) {
            result = attempt;
            usedSearchTool = false;
            return;
          }
        } catch (err: any) {
          lastError = err;
          if (err?.partialText && (!bestPartialFallback || err.partialText.length > bestPartialFallback.rawText.length)) {
            bestPartialFallback = {
              rawText: err.partialText,
              groundingMetadataList: Array.isArray(err.partialGrounding) ? err.partialGrounding : []
            };
          }
          if (isFatalChatError(err, callbacks?.signal)) {
            throw err;
          }
          markModelTemporaryFailure(model, err);
          console.warn(`[askAiQuestion] Direct stream ${model} failed:`, err?.status, err?.message);
        }
      }
    };

    const runGoogleSearchBackupAttempt = async () => {
      const isSearchCoolingDown = Date.now() < searchGroundingCooldownUntil;
      if (isSearchCoolingDown) return;

      const searchInstruction = buildKrishiSystemInstruction({
        weatherContext,
        catalogContextLine,
        isFollowUp,
        queryMode,
        isCompatibilityQuery: compatibilityQuery,
        searchAvailable: true,
        malwaKb
      });
      const searchThinkingLevel = queryMode === 'high_risk' ? 'medium' : 'low';
      const searchModels = getPrioritizedModels([PRIMARY_GEMINI_MODEL, FALLBACK_GEMINI_MODEL]);

      for (let idx = 0; idx < searchModels.length; idx++) {
        const model = searchModels[idx];
        callbacks?.onStatus?.('कृषि उत्तर तैयार हो रहा है...');
        apiCallsCount += 1;
        try {
          const attempt = await executeChatStreamAttempt({
            ai,
            model,
            contents,
            systemInstruction: searchInstruction,
            useSearch: true,
            thinkingLevel: searchThinkingLevel,
            firstChunkTimeoutMs: queryMode === 'high_risk' ? 28000 : 20000,
            inactivityTimeoutMs: 35000,
            externalSignal: callbacks?.signal,
            onTextUpdate: callbacks?.onChunk
          });
          if (attempt.rawText.trim()) {
            result = attempt;
            usedSearchTool = true;
            return;
          }
        } catch (searchErr: any) {
          lastError = searchErr;
          if (searchErr?.partialText && (!bestPartialFallback || searchErr.partialText.length > bestPartialFallback.rawText.length)) {
            bestPartialFallback = {
              rawText: searchErr.partialText,
              groundingMetadataList: Array.isArray(searchErr.partialGrounding) ? searchErr.partialGrounding : []
            };
          }
          if (isFatalChatError(searchErr, callbacks?.signal)) {
            throw searchErr;
          }
          if (isQuotaError(searchErr)) {
            searchGroundingCooldownUntil = Date.now() + 45 * 1000;
            console.warn(`[askAiQuestion] Search grounding 429 on ${model}, falling back safely to direct model.`);
            return;
          }
          markModelTemporaryFailure(model, searchErr);
          console.warn(`[askAiQuestion] Search stream on ${model} failed:`, searchErr?.status, searchErr?.message);
        }
      }
    };

    // Priority #1: In-App Verified ICAR / KVK / CIBRC Malwa Knowledge Base (fast, consistent, 0 Search quota cost)
    // Backup #2: Google Search + Gemini (for topics outside local KB, fresh schemes/varieties, or fallback)
    if (hasStrongLocalKb) {
      await runDirectAttempt();
      if (!result?.rawText?.trim()) {
        await runGoogleSearchBackupAttempt();
      }
    } else {
      await runGoogleSearchBackupAttempt();
      if (!result?.rawText?.trim()) {
        await runDirectAttempt();
      }
    }

    // 3. Complete non-streaming fallback if streaming stalled mid-way or failed on mobile network
    if (!result?.rawText?.trim() && !callbacks?.signal?.aborted) {
      const backupModels = getPrioritizedModels([PRIMARY_GEMINI_MODEL, FALLBACK_GEMINI_MODEL, TERTIARY_GEMINI_MODEL]);
      for (const backupModel of backupModels) {
        callbacks?.onStatus?.('कृषि उत्तर तैयार हो रहा है...');
        apiCallsCount += 1;
        const nonStreamController = new AbortController();
        const onExtAbort = () => nonStreamController.abort('AI_REQUEST_CANCELLED');
        callbacks?.signal?.addEventListener('abort', onExtAbort, { once: true });
        const nonStreamTimer = setTimeout(() => nonStreamController.abort('AI_REQUEST_TIMEOUT'), 40000);
        try {
          const nonStreamStarted = performance.now();
          const resp = await raceWithAbort(
            ai.models.generateContent({
              model: backupModel,
              contents,
              config: {
                systemInstruction: directInstruction,
                abortSignal: nonStreamController.signal,
                ...(!backupModel.includes('lite')
                  ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                  : {})
              }
            }),
            nonStreamController.signal
          );
          const textOut = typeof resp?.text === 'string' ? resp.text.trim() : '';
          if (textOut) {
            result = {
              rawText: textOut,
              groundingMetadataList: [],
              ttftMs: Math.round(performance.now() - nonStreamStarted),
              totalMs: Math.round(performance.now() - nonStreamStarted)
            };
            usedSearchTool = false;
            break;
          }
        } catch (err: any) {
          lastError = err;
          if (isFatalChatError(err, callbacks?.signal)) {
            throw err;
          }
        } finally {
          clearTimeout(nonStreamTimer);
          callbacks?.signal?.removeEventListener('abort', onExtAbort);
        }
      }
    }

    if (!result?.rawText?.trim() && bestPartialFallback?.rawText?.trim()) {
      result = {
        rawText: `${bestPartialFallback.rawText}...\n\n*(नेटवर्क रुकने के कारण उत्तर अधूरा रहा। पूरा उत्तर पाने के लिए नीचे "पूरा उत्तर दें" लिखें।)*`,
        groundingMetadataList: bestPartialFallback.groundingMetadataList,
        ttftMs: null,
        totalMs: Math.round(performance.now() - requestStartAt)
      };
    }

    const postProcessStartAt = performance.now();

    const rawAnswerText = result?.rawText?.trim();
    if (!rawAnswerText) {
      throw lastError || new Error("AI से उत्तर प्राप्त नहीं हो सका। कृपया पुनः प्रयास करें।");
    }

    const cleanText = rawAnswerText
      .replace(/\[\[VERIFICATION:\s*(VERIFIED|UNVERIFIED)\]\]/gi, '')
      .trim();

    const extracted = extractGroundingChatSources(result?.groundingMetadataList || []);
    const sources: KrishiChatSource[] = extracted.sources;
    const searchGrounded = usedSearchTool && (sources.length > 0 || extracted.hasWebSearchQueries);

    const hasGovtOrAcademicSource = sources.some(
      (s) => s.trustLevel === 'govt_official' || s.trustLevel === 'academic_brand'
    );

    let verificationStatus: KrishiVerificationStatus;
    if (hasStrongLocalKb && !usedSearchTool) {
      verificationStatus = 'verified';
    } else if (queryMode === 'general' && !usedSearchTool) {
      verificationStatus = 'general';
    } else if (usedSearchTool && hasGovtOrAcademicSource) {
      verificationStatus = 'verified';
    } else if (usedSearchTool && (sources.length > 0 || extracted.hasWebSearchQueries)) {
      verificationStatus = 'partial';
    } else {
      verificationStatus = 'unverified';
    }

    const postProcessDoneAt = performance.now();
    console.debug('[askAiQuestion Timing]', {
      queryMode,
      compatibilityQuery,
      kbMatchStrength: malwaKb.matchStrength,
      kbMatchedTopics: malwaKb.matchedTopics,
      useSearch: usedSearchTool,
      searchGrounded,
      apiCallsCount,
      prepMs: Math.round(prepDoneAt - requestStartAt),
      ttftMs: result?.ttftMs ?? null,
      apiTotalMs: result?.totalMs ?? null,
      postProcessMs: Math.round(postProcessDoneAt - postProcessStartAt),
      totalEndToEndMs: Math.round(postProcessDoneAt - requestStartAt),
      verificationStatus,
      sourcesCount: sources.length
    });

    return {
      text: cleanText,
      verificationStatus,
      searchGrounded,
      sources,
      queryMode
    };
  } catch (error: any) {
    if (error?.message === 'AI_REQUEST_CANCELLED' || callbacks?.signal?.aborted) {
      throw new Error('AI_REQUEST_CANCELLED');
    }
    const friendlyError = getFriendlyAiError(error);
    if (friendlyError.type === 'key_missing' || friendlyError.type === 'key_invalid') {
      throw friendlyError;
    }
    console.error("Gemini Chat Error:", error);
    throw new Error(friendlyError.message || error?.message || "त्रुटि हुई। कृपया पुनः प्रयास करें।");
  }
}

export interface ProductKnowledgeResult {
  productName: string;
  companyName: string;
  technicalName: string;
  category: string;
  formulation: string;
  activeIngredient: string;
  modeOfAction: string;
  fracIracHracGroup: string;
  targetCrops: string;
  targetPests: string;
  symptoms: string;
  usage: string;
  benefits: string;
  features: string;
  compatibleProducts: string;
  incompatibleProducts: string;
  waitingPeriod: string;
  phi: string;
  rei: string;
  toxicity: string;
  safetyInstructions: string;
  mixingOrder: string;
  sprayTiming: string;
  rainfastPeriod: string;
  storage: string;
  dosageLiquid?: {
    perLiter?: string;
    per15L?: string;
    per16L?: string;
    per20L?: string;
    per25L?: string;
    per200L?: string;
    per500L?: string;
    perBigha?: string;
    perAcre?: string;
  };
  dosagePowder?: {
    perLiter?: string;
    per15L?: string;
    per16L?: string;
    per20L?: string;
    per25L?: string;
    per200L?: string;
    per500L?: string;
    perBigha?: string;
    perAcre?: string;
  };
  dosageFertilizer?: {
    perPlant?: string;
    perPot?: string;
    perBigha?: string;
    perAcre?: string;
    perIrrigation?: string;
    perSpray?: string;
    perDrenching?: string;
    totalAmount?: string;
  };
  dosageSeeds?: {
    seedRatePerBigha: string;
    seedRatePerAcre: string;
    seedTreatment: string;
    sowingDepth: string;
    rowAndPlantSpacing: string;
    germinationDays: string;
    sowingSeason: string;
  };
  cropSpecificDosage: Array<{
    cropName: string;
    dosage: string;
    usage: string;
    sprayTime: string;
  }>;
  hasExactMatch: boolean;
  sources?: Array<{ title: string; uri: string }>;
  mismatchDetected?: boolean;
  mismatchWarning?: string;
  ocrUncertain?: boolean;
  uncertaintyNote?: string;
  scanMode?: 'single' | 'front_back';
  order?: number;
  createdAt?: number;
}

const DEFAULT_PRODUCT_KNOWLEDGE: ProductKnowledgeResult = {
  productName: "जानकारी उपलब्ध नहीं है",
  companyName: "उपलब्ध नहीं है",
  technicalName: "उपलब्ध नहीं है",
  category: "सामान्य",
  formulation: "उपलब्ध नहीं है",
  activeIngredient: "उपलब्ध नहीं है",
  modeOfAction: "उपलब्ध नहीं है",
  fracIracHracGroup: "उपलब्ध नहीं है",
  targetCrops: "सभी फसलें",
  targetPests: "सामान्य कीट",
  symptoms: "उपलब्ध नहीं है",
  usage: "उपलब्ध नहीं है",
  benefits: "उपलब्ध नहीं है",
  features: "उपलब्ध नहीं है",
  compatibleProducts: "केवल आधिकारिक प्रोडक्ट लेबल व कृषि विशेषज्ञ द्वारा प्रमाणित उत्पाद (मिलाने से पहले पुष्टि करें)",
  incompatibleProducts: "बिना सत्यापित लेबल पुष्टि किसी भी खाद, सल्फर, कॉपर, कैल्शियम या जैविक उत्पाद के साथ न मिलाएँ",
  waitingPeriod: "कोई नहीं",
  phi: "उपलब्ध नहीं है",
  rei: "उपलब्ध नहीं है",
  toxicity: "सामान्य",
  safetyInstructions: "सावधानीपूर्वक उपयोग करें। बच्चों की पहुँच से दूर रखें।",
  mixingOrder: "उपलब्ध नहीं है",
  sprayTiming: "सुबह या शाम",
  rainfastPeriod: "2 घंटे",
  storage: "ठंडी और सूखी जगह पर रखें",
  dosageLiquid: {
    perLiter: "उत्पाद अनुसार",
    per15L: "उत्पाद अनुसार",
    per16L: "उत्पाद अनुसार",
    per20L: "उत्पाद अनुसार",
    per25L: "उत्पाद अनुसार",
    per200L: "उत्पाद अनुसार",
    per500L: "उत्पाद अनुसार",
    perBigha: "उत्पाद अनुसार"
  },
  dosagePowder: {
    perLiter: "उत्पाद अनुसार",
    per15L: "उत्पाद अनुसार",
    per16L: "उत्पाद अनुसार",
    per20L: "उत्पाद अनुसार",
    per25L: "उत्पाद अनुसार",
    per200L: "उत्पाद अनुसार",
    per500L: "उत्पाद अनुसार",
    perBigha: "उत्पाद अनुसार"
  },
  dosageFertilizer: {
    perPlant: "उत्पाद अनुसार",
    perPot: "उत्पाद अनुसार",
    perBigha: "उत्पाद अनुसार",
    perIrrigation: "उपलब्ध नहीं है",
    perSpray: "उपलब्ध नहीं है",
    perDrenching: "उपलब्ध नहीं है",
    totalAmount: "उपलब्ध नहीं है"
  },
  dosageSeeds: {
    seedRatePerBigha: "उत्पाद/फसल अनुसार",
    seedRatePerAcre: "उत्पाद/फसल अनुसार",
    seedTreatment: "2-3 ग्राम या 3-5 मिली प्रति किग्रा बीज",
    sowingDepth: "3 से 5 सेमी",
    rowAndPlantSpacing: "फसल अनुसार (उदा. 30x10 सेमी)",
    germinationDays: "4 से 7 दिन",
    sowingSeason: "मौसम अनुसार"
  },
  cropSpecificDosage: [],
  hasExactMatch: false
};

function cleanAndParseJson<T>(jsonText: string): T {
  if (!jsonText || typeof jsonText !== 'string') {
    throw new Error("Empty JSON input");
  }

  let text = jsonText.trim();

  // Strip any accidental huge base64 data URLs or long strings that might have leaked into JSON
  text = text.replace(/data:image\/[a-zA-Z0-9+.-]+;base64,[A-Za-z0-9+/=]{100,}/g, '');
  text = text.replace(/"[^"]*(?:image|photo|base64|thumbnail)[^"]*"\s*:\s*"[A-Za-z0-9+/=]{500,}"/gi, '""');

  // 1. Remove markdown code blocks (```json ... ``` or ``` ... ```) if present
  if (text.includes("```")) {
    const codeBlockMatch = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
    if (codeBlockMatch && codeBlockMatch[1]) {
      text = codeBlockMatch[1].trim();
    } else {
      text = text.replace(/```(?:json)?/gi, "").replace(/```/g, "").trim();
    }
  }

  // 2. Extract substring between first '{' and last '}' (or first '[' and last ']')
  const firstBrace = text.indexOf('{');
  const lastBrace = text.lastIndexOf('}');
  const firstBracket = text.indexOf('[');
  const lastBracket = text.lastIndexOf(']');

  if (firstBrace !== -1 && lastBrace !== -1 && (firstBracket === -1 || firstBrace < firstBracket)) {
    text = text.substring(firstBrace, lastBrace + 1);
  } else if (firstBracket !== -1 && lastBracket !== -1) {
    text = text.substring(firstBracket, lastBracket + 1);
  } else if (firstBrace !== -1 && lastBrace === -1) {
    text = text.substring(firstBrace);
  }

  // 3. Fast path: Direct standard JSON.parse
  try {
    return JSON.parse(text) as T;
  } catch (directError: any) {
    // 4. Try jsonrepair (reliably fixes unescaped internal quotes, unescaped newlines, trailing commas, cut-off strings, missing closing braces)
    try {
      const repaired = jsonrepair(text);
      return JSON.parse(repaired) as T;
    } catch (repairError: any) {
      // 5. Fallback: Clean Hindi punctuation outside string literals (like Devanagari danda '।' before JSON tokens)
      try {
        const sanitized = text
          .replace(/:\s*[।०]/g, ': ""')
          .replace(/,(\s*[\]}])/g, '$1');
        const repaired2 = jsonrepair(sanitized);
        return JSON.parse(repaired2) as T;
      } catch (finalErr: any) {
        console.warn("[cleanAndParseJson] Parse notice:", finalErr?.message, "Text snippet:", text.substring(0, 120));
        throw new Error(`JSON parsing failed: ${finalErr?.message || repairError?.message || directError?.message}`);
      }
    }
  }
}

export function enrichGovernmentSources(category: string, existingSources?: Array<{ title: string; uri: string }>): Array<{ title: string; uri: string }> {
  const sources: Array<{ title: string; uri: string }> = [...(existingSources || [])];
  const cat = (category || "").toLowerCase();

  const addIfMissing = (title: string, uri: string) => {
    if (!sources.some(s => s.uri === uri || s.title.includes(title.substring(0, 12)))) {
      sources.push({ title, uri });
    }
  };

  if (cat.includes("कीट") || cat.includes("फफूंद") || cat.includes("खरपतवार") || cat.includes("pgr") || cat.includes("टॉनिक") || cat.includes("insecticide") || cat.includes("fungicide") || cat.includes("herbicide")) {
    addIfMissing("केंद्रीय कीटनाशक बोर्ड एवं पंजीकरण समिति (CIBRC, कृषि मंत्रालय भारत सरकार)", "https://cibrc.nic.in");
    addIfMissing("पादप संरक्षण, संगरोध एवं भंडारण निदेशालय (DPPQS भारत सरकार)", "https://ppqs.gov.in");
    addIfMissing("भारतीय कृषि अनुसंधान परिषद (ICAR - फसल कीट एवं रोग प्रबंधन)", "https://icar.org.in");
  } else if (cat.includes("खाद") || cat.includes("उर्वरक") || cat.includes("fertilizer") || cat.includes("पोषक") || cat.includes("micronutrient") || cat.includes("यूरिया") || cat.includes("dap")) {
    addIfMissing("उर्वरक नियंत्रण आदेश (FCO - उर्वरक विभाग, रसायन एवं उर्वरक मंत्रालय भारत सरकार)", "https://fert.nic.in");
    addIfMissing("भारतीय कृषि अनुसंधान परिषद (ICAR - मृदा स्वास्थ्य एवं पोषण प्रबंधन)", "https://icar.org.in");
    addIfMissing("कृषि एवं किसान कल्याण मंत्रालय (Agricoop भारत सरकार)", "https://agricoop.gov.in");
  } else if (cat.includes("बीज") || cat.includes("seed") || cat.includes("चारा") || cat.includes("fodder")) {
    addIfMissing("भारतीय चारागाह एवं चारा अनुसंधान संस्थान (ICAR-IGFRI झाँसी)", "https://igfri.icar.gov.in");
    addIfMissing("राष्ट्रीय बीज निगम (National Seeds Corporation - भारत सरकार)", "https://indiaseeds.gov.in");
    addIfMissing("कृषि एवं किसान कल्याण मंत्रालय (बीज विकास प्रभाग भारत सरकार)", "https://agricoop.gov.in");
  } else {
    addIfMissing("केंद्रीय कीटनाशक बोर्ड एवं पंजीकरण समिति (CIBRC भारत सरकार)", "https://cibrc.nic.in");
    addIfMissing("भारतीय कृषि अनुसंधान परिषद (ICAR)", "https://icar.org.in");
    addIfMissing("कृषि एवं किसान कल्याण मंत्रालय (भारत सरकार)", "https://agricoop.gov.in");
  }

  return sources;
}

function safeParseProductKnowledge(jsonText: string): ProductKnowledgeResult {
  try {
    const parsed = cleanAndParseJson<any>(jsonText);
    
    // Ensure we merge with defaults so we never have undefined/null values that crash the UI
    const result: ProductKnowledgeResult = {
      ...DEFAULT_PRODUCT_KNOWLEDGE,
      ...parsed
    };

    // Ensure object fields are actually objects
    if (parsed.dosageLiquid && typeof parsed.dosageLiquid === 'object') {
      result.dosageLiquid = { ...DEFAULT_PRODUCT_KNOWLEDGE.dosageLiquid, ...parsed.dosageLiquid };
    } else {
      result.dosageLiquid = { ...DEFAULT_PRODUCT_KNOWLEDGE.dosageLiquid };
    }

    if (parsed.dosagePowder && typeof parsed.dosagePowder === 'object') {
      result.dosagePowder = { ...DEFAULT_PRODUCT_KNOWLEDGE.dosagePowder, ...parsed.dosagePowder };
    } else {
      result.dosagePowder = { ...DEFAULT_PRODUCT_KNOWLEDGE.dosagePowder };
    }

    if (parsed.dosageFertilizer && typeof parsed.dosageFertilizer === 'object') {
      result.dosageFertilizer = { ...DEFAULT_PRODUCT_KNOWLEDGE.dosageFertilizer, ...parsed.dosageFertilizer };
    } else {
      result.dosageFertilizer = { ...DEFAULT_PRODUCT_KNOWLEDGE.dosageFertilizer };
    }

    if (parsed.dosageSeeds && typeof parsed.dosageSeeds === 'object') {
      result.dosageSeeds = { ...DEFAULT_PRODUCT_KNOWLEDGE.dosageSeeds, ...parsed.dosageSeeds };
    } else {
      result.dosageSeeds = { ...DEFAULT_PRODUCT_KNOWLEDGE.dosageSeeds };
    }

    // Ensure cropSpecificDosage is always an array of objects
    if (Array.isArray(parsed.cropSpecificDosage)) {
      result.cropSpecificDosage = parsed.cropSpecificDosage.map((item: any) => ({
        cropName: item?.cropName || "अज्ञात फसल",
        dosage: item?.dosage || "उपलब्ध नहीं है",
        usage: item?.usage || "उपलब्ध नहीं है",
        sprayTime: item?.sprayTime || "उपलब्ध नहीं है"
      }));
    } else {
      result.cropSpecificDosage = [];
    }

    // Handle sources and enrich with verified government agricultural portals
    const rawSources = Array.isArray(parsed.sources) ? parsed.sources : [];
    result.sources = enrichGovernmentSources(result.category, rawSources);

    // Determine hasExactMatch accurately:
    // If a legitimate product name was extracted (not a dummy error string) and no Front/Back mismatch occurred, it IS recognized!
    const hasValidName = Boolean(
      result.productName && 
      result.productName !== "जानकारी उपलब्ध नहीं है" && 
      !result.productName.includes("पहचान नहीं") &&
      !result.productName.includes("उपलब्ध नहीं")
    );

    result.mismatchDetected = Boolean(parsed.mismatchDetected);
    result.mismatchWarning = typeof parsed.mismatchWarning === 'string' ? parsed.mismatchWarning.trim() : undefined;
    result.ocrUncertain = Boolean(parsed.ocrUncertain);
    result.uncertaintyNote = typeof parsed.uncertaintyNote === 'string' ? parsed.uncertaintyNote.trim() : undefined;
    result.hasExactMatch = result.mismatchDetected ? false : hasValidName;

    return result;
  } catch (error) {
    console.error("safeParseProductKnowledge Error, returning default object", error);
    return { ...DEFAULT_PRODUCT_KNOWLEDGE, hasExactMatch: false };
  }
}

export async function getProductKnowledge(query: string, userApiKey?: string): Promise<ProductKnowledgeResult> {
  try {
    const ai = getAI(userApiKey);
    if (!ai) throw new Error("GEMINI_KEY_NOT_SET");

    const prompt = `आप भारत के शीर्षस्थ कृषि वैज्ञानिक, पौध संरक्षण विशेषज्ञ एवं CIBRC/ICAR नियामक सलाहकार हैं, जो 'फल्सावदिया कृषि बाजार' का प्रतिनिधित्व करते हैं।
आपका कार्य कृषि उत्पाद: "${query}" पर आधिकारिक भारत सरकार (CIBRC, ICAR, DPPQS, FCO, SAUs) एवं निर्माता टेक्निकल शोध के आधार पर 100% प्रामाणिक, अत्यधिक विस्तृत (Detailed) और वैज्ञानिक रूप से बिल्कुल सटीक (100% Accurate) कृषि रिपोर्ट तैयार करना है।

अति-महत्वपूर्ण शुद्धता एवं विस्तृत विवरण के नियम:
1. **कोई संक्षिप्त उत्तर न दें (Fully Detailed)**: प्रत्येक फील्ड में गहन, वैज्ञानिक व किसान-उपयोगी विवरण होना अनिवार्य है। आधी-अधूरी जानकारी बिल्कुल न दें।
2. **100% सरल, स्पष्ट एवं सम्मानजनक हिंदी**: संपूर्ण रिपोर्ट केवल और केवल सरल हिंदी में हो। टेक्निकल रसायनों के नाम के साथ कोष्ठक में अंग्रेजी नाम लिख सकते हैं (उदा. 'क्लोरेंट्रानिलिप्रोल (Chlorantraniliprole 18.5% SC)')।
3. **सटीक व वास्तविक डोज़ (Strict Scientific Accuracy - No Guesswork)**:
   - हर उत्पाद की आधिकारिक अनुमोदित मात्रा (CIBRC label claim) के अनुसार ही सटीक डोज़ बताएं।
   - यदि उत्पाद तरल (Liquid EC/SC/SL/FS) है: तो dosageLiquid में प्रति 1 लीटर पानी (उदा. 0.3-0.5 ml या 2-3 ml जैसा भी वास्तविक लेबल हो), 15L पंप, 16L बैटरी पंप, 20L पावर पंप, 25L ट्रॉली पंप, 200L ड्रम, 500L टैंकर, और प्रति 1 बीघा व एकड़ की वास्तविक मिलीलीटर मात्रा लिखें।
   - यदि उत्पाद पाउडर/दानेदार (Powder/Granule WP/SP/WDG/GR) है: तो dosagePowder में प्रति लीटर, 15L पंप, 20L पंप, 200L ड्रम और प्रति बीघा व एकड़ की वास्तविक ग्राम/किग्रा मात्रा लिखें।
   - यदि उत्पाद उर्वरक/खाद (Fertilizer/Micronutrient) है: तो dosageFertilizer में प्रति पौधा, प्रति गमला, प्रति बीघा, प्रति सिंचाई, स्प्रे व ड्रेंचिंग की सही मात्रा भरें।
   - यदि उत्पाद बीज (Seed) या बीजोपचार (Seed Treatment) है: तो dosageSeeds में { seedRatePerBigha, seedRatePerAcre, seedTreatment (बीजोपचार की प्रति किग्रा बीज मात्रा), sowingDepth, rowAndPlantSpacing, germinationDays, sowingSeason } की सही जानकारी दें।
4. **फसलवार विशिष्ट डोज़ (Crop Specific Dosage)**: कम से कम 4 से 6 फसलों (उदा. सोयाबीन, चना, गेहूं, धान, मिर्च, टमाटर, कपास आदि) के लिए एक सारणी जिसमें cropName, dosage (मात्रा प्रति बीघा/एकड़), usage (छिड़काव/ड्रेंचिंग विधि) और sprayTime (छिड़काव का सही समय) स्पष्ट हो।
5. **विस्तृत कार्यप्रणाली (Mode of Action)**: कम से कम 2-3 वाक्यों में वैज्ञानिक रूप से समझाएं कि यह दवा कीट या फफूंद के शरीर में (जैसे रयानॉडाइन रिसेप्टर्स, तंत्रिका तंत्र, कोशिका विभाजन आदि पर) कैसे काम करती है।
6. **पहचान के लक्षण (Symptoms)**: फसल को देखकर किसान कैसे समझें कि इस उत्पाद की आवश्यकता है।
7. **टैंक मिक्सिंग एवं Fertigation/Soil अनुकूलता (STRICT Compatibility Verification - No Guessing)**:
   - \`compatibleProducts\` और \`incompatibleProducts\` में ICAR, कृषि विश्वविद्यालय व निर्माता लेबल के आधार पर सटीक जानकारी दें (अनुमान से "सभी सामान्य उत्पाद" कतई न लिखें)।
   - विशेष नियम जांचें:
     * **Calcium Nitrate** को Sulphate खादों, Sulphur या Phosphate (DAP/NPK) के साथ Tank/Fertigation घोल में **कदापि** compatible न बताएं (अवक्षेप/चोकिंग); Soil में अलग दिन/सिंचाई अंतराल का स्पष्ट उल्लेख करें।
     * **Phosphate/DAP/NPK** को साधारण **Zinc Sulphate** (या धातु सल्फेट) के साथ **कदापि** compatible न लिखें (Zinc Phosphate lock-up) — **Chelated Zn-EDTA** का अंतर व pH शर्त स्पष्ट करें।
     * **Mycorrhiza, Trichoderma, Rhizobium, PSB, Azotobacter** को **Sulphur** (फफूँदनाशक प्रभाव) व रासायनिक फफूँदनाशक के साथ **incompatible** लिखें और सुरक्षित दिनों का अंतराल बताएं।
     * **Blue Copper (Copper Oxychloride / Copper Hydroxide)** को स्प्रे टंकी में **अकेला** ही चलाने की सलाह दें; **Chelated Copper (EDTA)** हो तो लेबल/pH, क्षारीय/लाइम-सल्फर, हर्बिसाइड व बायो-फफूँदनाशक की सावधानी स्पष्ट लिखें।
   - Tank Mix बनाम Fertigation (ड्रिप स्टॉक टैंक) बनाम Soil Application का अंतर और Jar Test की सीमा (केवल भौतिक घोल जांच, रासायनिक/जैविक/फसल सुरक्षा की पूरी गारंटी नहीं) स्पष्ट लिखें। यदि किसी उत्पाद की Compatibility सत्यापित न हो, तो साफ लिखें कि "बिना लेबल पुष्टि अन्य उत्पादों के साथ न मिलाएँ"।
8. **सुरक्षा एवं प्रतीक्षा अवधि**: तुड़ाई से पहले सुरक्षित अंतर (PHI/Waiting Period), खेत में प्रवेश निषेध (REI), टॉक्सिसिटी त्रिकोण का रंग (हरा/नीला/पीला/लाल), फसल झुलसने (Phytotoxicity) और CIBRC पंजीकरण की सावधानियां।
9. **आउटपुट फॉर्मेट**: केवल और केवल वैध JSON स्ट्रिंग लौटाएं (इमोजी का उपयोग बिल्कुल न करें)।`;

    const systemInstruction = "You are an expert agricultural inputs consultant representing 'फल्सावदिया कृषि बाजार' (Falsawdiya Krishi Bazar), Shamgarh, MP. Shop timings: 8:00 AM to 8:00 PM. Address: Dimple Chauraha, Near Kshatriya Khati Manglik Bhawan, Shamgarh (458883). MANDATORY REQUIREMENT: Cross-verify technical data, CIBRC registration, PHI, dosages, and Tank/Fertigation/Soil Compatibility using Google Search & ICAR/Manufacturer labels. NEVER fabricate compatibility or say 'सभी सामान्य उत्पाद' without checking Calcium+S/P, Phosphate+Zinc Sulphate, Mycorrhiza+Sulphur/Fungicide, and Blue Copper vs Chelated rules. Respond 100% in simple, respectful HINDI (no emojis). Return strictly valid JSON. STRICT RULE ON NAME: Only use 'फल्सावदिया' (never 'फालसावदिया').";

    let response: any = null;
    let lastError: any = null;

    // Prioritized model chain: gemini-3.6-flash -> gemini-3.5-flash -> fallback
    const healthyModels = getPrioritizedModels();
    for (const model of healthyModels) {
      // 1. Try Google Search Grounding + Medium Thinking first for verified compatibility & label claims
      if (Date.now() >= searchGroundingCooldownUntil) {
        try {
          response = await ai.models.generateContent({
            model,
            contents: prompt,
            config: {
              systemInstruction,
              tools: [{ googleSearch: {} }],
              thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
              responseMimeType: "application/json"
            }
          });
          if (response?.text) {
            const parsed = safeParseProductKnowledge(response.text);
            if (
              parsed &&
              parsed.productName &&
              parsed.productName !== "जानकारी उपलब्ध नहीं है" &&
              !parsed.productName.includes("पहचान नहीं") &&
              !parsed.productName.includes("पहचाना नहीं")
            ) {
              const groundedMeta = response?.candidates?.[0]?.groundingMetadata;
              const groundedSources = groundedMeta
                ? extractGroundingChatSources([groundedMeta]).sources.map((s) => ({ title: s.title, uri: s.uri }))
                : [];
              parsed.sources = enrichGovernmentSources(parsed.category, [...groundedSources, ...(parsed.sources || [])]);
              return parsed;
            }
          }
        } catch (searchJsonErr: any) {
          if (isQuotaError(searchJsonErr)) {
            searchGroundingCooldownUntil = Date.now() + 45 * 1000;
          }
          console.warn(`[getProductKnowledge] Search+JSON on ${model} notice:`, searchJsonErr?.status, searchJsonErr?.message?.substring(0, 80));
        }
      }

      // 2. Clean direct JSON fallback on the same model
      try {
        response = await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            systemInstruction,
            responseMimeType: "application/json"
          }
        });

        if (response?.text) {
          const parsed = safeParseProductKnowledge(response.text);
          if (
            parsed && 
            parsed.productName && 
            parsed.productName !== "जानकारी उपलब्ध नहीं है" && 
            !parsed.productName.includes("पहचान नहीं") &&
            !parsed.productName.includes("पहचाना नहीं")
          ) {
            parsed.sources = enrichGovernmentSources(parsed.category, parsed.sources);
            return parsed;
          }
        }
      } catch (directErr: any) {
        markModelTemporaryFailure(model, directErr);
        lastError = directErr;
        console.warn(`[getProductKnowledge] Model ${model} attempt notice:`, directErr?.status, directErr?.message?.substring(0, 80));
      }
    }

    if (!response?.text) {
      throw lastError || new Error("उत्पाद की विस्तृत जानकारी प्राप्त नहीं हो सकी।");
    }

    const result = safeParseProductKnowledge(response.text);

    if (!result.productName || result.productName === "जानकारी उपलब्ध नहीं है" || result.productName.includes("पहचान नहीं") || result.productName.includes("पहचाना नहीं")) {
      throw new Error("इस उत्पाद की जानकारी नहीं मिल सकी। कृपया सही नाम या स्पेलिंग (जैसे: कोराजन, यूरिया, इमिडाक्लोप्रिड, साफ) लिखकर पुनः प्रयास करें।");
    }

    result.sources = enrichGovernmentSources(result.category, result.sources);
    return result;
  } catch (error: any) {
    console.warn("Gemini Product Knowledge Error:", error);
    const friendlyError = getFriendlyAiError(error);
    if (friendlyError.type === 'key_missing' || friendlyError.type === 'key_invalid') {
      throw friendlyError;
    }
    throw new Error(error?.message || friendlyError.message || "जानकारी खोजने में त्रुटि हुई। कृपया पुनः प्रयास करें।");
  }
}

export interface ProductScanImagesInput {
  frontImage?: string | null;
  backImage?: string | null;
}

function extractInlineImagePart(dataUrl: string): { inlineData: { mimeType: string; data: string } } {
  let mimeType = "image/jpeg";
  if (dataUrl.startsWith("data:")) {
    const match = dataUrl.match(/^data:([^;]+);base64,/);
    if (match && match[1]) {
      mimeType = match[1];
    }
  }
  const cleanData = dataUrl.split(',')[1] || dataUrl;
  return {
    inlineData: {
      mimeType,
      data: cleanData
    }
  };
}

export async function analyzeProductImage(
  imageInput: string | ProductScanImagesInput,
  userApiKey?: string
): Promise<ProductKnowledgeResult> {
  try {
    const ai = getAI(userApiKey);
    if (!ai) throw new Error("GEMINI_KEY_NOT_SET");

    const normalizedInput: ProductScanImagesInput =
      typeof imageInput === 'string'
        ? { frontImage: imageInput, backImage: null }
        : { frontImage: imageInput?.frontImage || null, backImage: imageInput?.backImage || null };

    const hasFront = Boolean(normalizedInput.frontImage && normalizedInput.frontImage.trim().length > 0);
    const hasBack = Boolean(normalizedInput.backImage && normalizedInput.backImage.trim().length > 0);

    if (!hasFront && !hasBack) {
      throw new Error("स्कैन करने के लिए कम से कम एक उत्पाद फोटो आवश्यक है।");
    }

    const isDualPhoto = hasFront && hasBack;
    const scanMode: 'single' | 'front_back' = isDualPhoto ? 'front_back' : 'single';

    const photoContextInstruction = isDualPhoto
      ? `आपको एक ही कृषि उत्पाद की 2 फोटो दी जा रही हैं:
   - **PHOTO 1 (Front Side / सामने का हिस्सा)**: ब्रांड नाम, उत्पाद प्रकार, पैकेट/बोतल का मुख्य चेहरा और फ्रंट विवरण पढ़ने के लिए।
   - **PHOTO 2 (Back Side / पीछे का हिस्सा)**: टेक्निकल नाम (Technical Composition), सक्रिय घटक (% w/w), फॉर्मूलेशन कोड, निर्माता कंपनी, CIBRC/FCO पंजीकरण संख्या, प्रतीक्षा अवधि (PHI), और सुरक्षा निर्देश पढ़ने के लिए।
   दोनों फोटो के टेक्स्ट को संयुक्त रूप से (Joint OCR) जोड़कर उत्पाद की 100% सटीक पहचान करें।`
      : hasFront
        ? `आपको कृषि उत्पाद की 1 फोटो (Front Side / सामने का हिस्सा) दी जा रही है। फोटो पर दिख रहे ब्रांड नाम, पैकेट/बोतल के टेक्स्ट और किसी भी दिख रहे टेक्निकल विवरण से उत्पाद की पहचान करें।`
        : `आपको कृषि उत्पाद की 1 फोटो (Back Side / पीछे का हिस्सा) दी जा रही है। लेबल पर छपे टेक्निकल नाम, Composition %, कंपनी का नाम और CIBRC/FCO विवरण से उत्पाद की पहचान करें।`;

    const prompt = `आप भारत के शीर्षस्थ कृषि वैज्ञानिक, पौध संरक्षण विशेषज्ञ, मल्टी-इमेज OCR एनालिस्ट एवं CIBRC/ICAR नियामक सलाहकार हैं, जो 'फल्सावदिया कृषि बाजार' का प्रतिनिधित्व करते हैं।
आपका कार्य संलग्न कृषि उत्पाद (कीटनाशक की बोतल, फफूंदनाशक का पाउच, खरपतवारनाशक, टॉनिक/PGR, सूक्ष्म पोषक तत्व, उर्वरक/खाद की बोरी, या बीज पैकेट) की फोटो का गहन विश्लेषण करना है और 100% सटीक, अत्यधिक विस्तृत (Detailed) व प्रामाणिक कृषि रिपोर्ट तैयार करना है।

${photoContextInstruction}

अति-महत्वपूर्ण विश्लेषण, विरोधाभास जांच एवं नियामक मानक (Joint OCR & Verification):
1. **संयुक्त OCR व पैकेजिंग टेक्स्ट एक्सट्रैक्शन**: दोनों लेबल (जो उपलब्ध हों) पर छपे समस्त अक्षर, ब्रांड नाम, टेक्निकल रसायन नाम, सांद्रता (% w/w या % w/v), फॉर्मूलेशन कोड (EC, SC, SL, WP, SP, WDG, SG, ZC, FS आदि), निर्माता कंपनी और CIBRC/FCO पंजीकरण नंबर को ध्यानपूर्वक पढ़ें।
2. **विरोधाभास जांच (Contradiction Check - अत्यंत महत्वपूर्ण)**:
   - यदि 2 फोटो दी गई हैं और PHOTO 1 (Front) तथा PHOTO 2 (Back) स्पष्ट रूप से **दो अलग-अलग उत्पादों** या असंगत ब्रांड/रासायनिक श्रेणियों की प्रतीत होती हैं (जैसे फ्रंट पर कोई कीटनाशक ब्रांड और बैक पर कोई बिल्कुल अलग खरपतवारनाशक/कंपनी का लेबल), तो उन्हें जबरदस्ती मिलाकर गलत जानकारी न दें!
   - ऐसी स्थिति में JSON में \`"mismatchDetected": true\` सेट करें, \`"mismatchWarning"\` में सरल हिंदी में स्पष्ट कारण लिखें (जैसे दोनों फोटो में कौन-कौन से अलग उत्पाद दिखे), \`"hasExactMatch": false\` रखें और \`"productName"\` में स्पष्ट चेतावनी लिखें।
3. **अस्पष्टता व अनुमान न लगाने का नियम (Strict Anti-Guesswork Rule)**:
   - यदि फोटो धुंधली है, चमक (glare) के कारण टेक्निकल नाम/Composition पढ़ा नहीं जा रहा है, और फ्रंट ब्रांड से भी पक्का टेक्निकल सुनिश्चित नहीं हो पा रहा है, तो **गलत या अनुमानित केमिकल नाम व डोज़ कतई न लिखें**।
   - ऐसी स्थिति में \`"ocrUncertain": true\` सेट करें और \`"uncertaintyNote"\` में सरल हिंदी में लिखें कि कौन-सी जानकारी स्पष्ट नहीं दिख रही (और यदि केवल Front फोटो दी गई थी, तो Back Side की साफ फोटो जोड़ने का सुझाव दें)।
   - यदि फोटो कृषि उत्पाद की ही नहीं है तो \`"productName"\` में \`"पहचान नहीं हो सकी"\` लिखें।
4. **सरकारी मानकों से मिलान**: जब उत्पाद और टेक्निकल स्पष्ट हो जाए, तो CIBRC (केंद्रीय कीटनाशक बोर्ड), ICAR एवं उर्वरक नियंत्रण आदेश (FCO) के आधिकारिक पंजीकृत दावों के अनुसार सटीक विवरण भरें।
5. **100% केवल सरल हिंदी**: भारतीय किसान इस रिपोर्ट को पढ़ेंगे। समस्त विवरण, फायदे, सावधानियां, कार्यप्रणाली, फसलें, कीट व मात्राएं सरल, स्पष्ट व सम्मानजनक हिंदी में ही लिखें (टेक्निकल रसायनों के साथ कोष्ठक में अंग्रेजी नाम लिख सकते हैं)।
6. **सटीक व विस्तृत JSON फील्ड्स**:
   - productName: उत्पाद का पूरा ब्रांड नाम व हिंदी उच्चारण
   - companyName: मूल निर्माता कंपनी
   - technicalName: सक्रिय टेक्निकल रसायन, सांद्रता व फॉर्मूलेशन (यदि फोटो में साफ़ पढ़ा न जा सके और निश्चित न हो तो "लेबल अस्पष्ट - कृपया बैक फोटो स्पष्ट दें" लिखें)
   - category: सटीक श्रेणी (कीटनाशक, फफूंदनाशक, खरपतवारनाशक, खाद, बीज आदि)
   - formulation: फॉर्मूलेशन का प्रकार (SC, EC, WP, WDG, SL आदि)
   - activeIngredient: सक्रिय घटक
   - modeOfAction: कार्य करने का सटीक वैज्ञानिक तरीका (कम से कम 2-3 वाक्यों में)
   - fracIracHracGroup: ग्रुप कोड
   - targetCrops: कम से कम 6 से 8 प्रमुख भारतीय फसलें
   - targetPests: सभी लक्षित कीट, रोग व इल्लियां
   - symptoms: खेत में फसल पर दिखाई देने वाले लक्षण
   - usage: छिड़काव विधि, पानी की मात्रा, नोजल
   - benefits: 5 से 6 विस्तृत बिंदुवार फायदे
   - features: विशेष तकनीकी खूबियां
   - compatibleProducts & incompatibleProducts: लेबल, ICAR व रासायनिक/जैविक नियमों के अनुसार सटीक जानकारी दें (अनुमान से "सभी सामान्य उत्पाद" न लिखें)। Calcium Nitrate vs Sulphate/Sulphur/Phosphate (अवक्षेप), Phosphate vs Zinc Sulphate (Lock-up) बनाम Chelated Zn-EDTA, Mycorrhiza/Trichoderma/Biofertilizers vs Sulphur/Fungicides, Blue Copper (अकेला स्प्रे) बनाम Chelated Copper-EDTA, Tank Mix बनाम Fertigation बनाम Soil Application तथा Jar Test की सीमा का स्पष्ट ध्यान रखें। यदि पक्की Compatibility ज्ञात न हो तो लिखें: "सत्यापित Compatibility जानकारी उपलब्ध नहीं — बिना लेबल पुष्टि न मिलाएँ"।
   - waitingPeriod, phi, rei, toxicity, safetyInstructions, mixingOrder (WALES नियम), sprayTiming, rainfastPeriod, storage
   - mismatchDetected: boolean (true केवल तब जब फ्रंट और बैक फोटो अलग-अलग उत्पादों की हों)
   - mismatchWarning: string (विरोधाभास होने पर सरल हिंदी चेतावनी, अन्यथा "")
   - ocrUncertain: boolean (true जब टेक्निकल/कंपोज़िशन धुंधला या अपूर्ण हो)
   - uncertaintyNote: string (अस्पष्टता का कारण व सुझाव सरल हिंदी में, अन्यथा "")
7. **प्रत्येक स्प्रेयर हेतु सटीक वास्तविक मात्रा (Accurate Dosages)**:
   - dosageLiquid: { perLiter, per15L, per16L, per20L, per25L, per200L, per500L, perBigha, perAcre } - सही मिलीलीटर मात्रा
   - dosagePowder: { perLiter, per15L, per16L, per20L, per25L, per200L, per500L, perBigha, perAcre } - सही ग्राम/किग्रा मात्रा
   - dosageFertilizer: { perPlant, perPot, perBigha, perAcre, perIrrigation, perSpray, perDrenching, totalAmount }
   - dosageSeeds: { seedRatePerBigha, seedRatePerAcre, seedTreatment, sowingDepth, rowAndPlantSpacing, germinationDays, sowingSeason }
   - cropSpecificDosage: कम से कम 4 से 6 फसलों हेतु { cropName, dosage, usage, sprayTime }
8. **पहचान की स्थिति**: सही पहचान होने पर 'hasExactMatch' को true सेट करें।
9. कोई base64 या इमेज स्ट्रिंग आउटपुट JSON में न दें।
10. आउटपुट केवल और केवल वैध JSON स्ट्रिंग लौटाएं (इमोजी का उपयोग बिल्कुल न करें)।`;

    const systemInstruction = "You are an expert agricultural inputs consultant representing 'फल्सावदिया कृषि बाजार' (Falsawdiya Krishi Bazar), Shamgarh, MP. Shop timings: 8:00 AM to 8:00 PM. Address: Dimple Chauraha, Near Kshatriya Khati Manglik Bhawan, Shamgarh (458883). MANDATORY REQUIREMENT: Analyze single or dual (Front & Back) packaging images with extreme accuracy using joint OCR. Never fabricate technical compositions if unreadable, and always flag Front vs Back product contradictions honestly. Cross-verify Compatibility (Ca+S/P, P+ZnSO4 vs Chelated, Mycorrhiza+Sulphur/Fungicide, Blue Copper vs Chelated Copper, Tank vs Fertigation vs Soil), PHI, and dosages via Google Search & CIB&RC/ICAR standards. Respond 100% in simple, respectful HINDI (no emojis). Never echo base64 image data. Return strictly valid JSON. STRICT RULE ON NAME: Only use 'फल्सावदिया' (never 'फालसावदिया').";

    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [
      { text: prompt }
    ];

    if (hasFront && normalizedInput.frontImage) {
      parts.push({ text: "--- PHOTO 1: PRODUCT FRONT SIDE (सामने का हिस्सा) ---" });
      parts.push(extractInlineImagePart(normalizedInput.frontImage));
    }

    if (hasBack && normalizedInput.backImage) {
      parts.push({ text: "--- PHOTO 2: PRODUCT BACK SIDE (पीछे का हिस्सा - Composition / Technical / CIBRC) ---" });
      parts.push(extractInlineImagePart(normalizedInput.backImage));
    }

    let response: any = null;
    let lastError: any = null;

    const candidateModels = getPrioritizedModels();
    for (const model of candidateModels) {
      // 1. Try Google Search Grounding + Medium Thinking first for verified compatibility & label confirmation
      if (Date.now() >= searchGroundingCooldownUntil) {
        try {
          response = await ai.models.generateContent({
            model,
            contents: parts,
            config: {
              systemInstruction,
              tools: [{ googleSearch: {} }],
              thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
              responseMimeType: "application/json"
            }
          });
          if (response?.text) {
            const parsed = safeParseProductKnowledge(response.text);
            if (parsed && parsed.productName) {
              parsed.scanMode = scanMode;
              const groundedMeta = response?.candidates?.[0]?.groundingMetadata;
              const groundedSources = groundedMeta
                ? extractGroundingChatSources([groundedMeta]).sources.map((s) => ({ title: s.title, uri: s.uri }))
                : [];
              parsed.sources = enrichGovernmentSources(parsed.category, [...groundedSources, ...(parsed.sources || [])]);
              return parsed;
            }
          }
        } catch (searchImgErr: any) {
          if (isQuotaError(searchImgErr)) {
            searchGroundingCooldownUntil = Date.now() + 45 * 1000;
          }
          console.warn(`[analyzeProductImage] Search+JSON on ${model} notice:`, searchImgErr?.status, searchImgErr?.message?.substring(0, 80));
        }
      }

      // 2. Clean direct JSON fallback on the same model
      try {
        response = await ai.models.generateContent({
          model,
          contents: parts,
          config: {
            systemInstruction,
            responseMimeType: "application/json"
          }
        });
        if (response?.text) {
          const parsed = safeParseProductKnowledge(response.text);
          if (parsed && parsed.productName) {
            parsed.scanMode = scanMode;
            parsed.sources = enrichGovernmentSources(parsed.category, parsed.sources);
            return parsed;
          }
        }
      } catch (err: any) {
        markModelTemporaryFailure(model, err);
        lastError = err;
        console.warn(`[analyzeProductImage] Candidate ${model} notice:`, err?.status, err?.message?.substring(0, 80));
      }
    }

    if (!response?.text) {
      throw lastError || new Error("छवि का विस्तृत विश्लेषण नहीं हो सका।");
    }

    const result = safeParseProductKnowledge(response.text);
    result.scanMode = scanMode;
    result.sources = enrichGovernmentSources(result.category, result.sources);
    return result;
  } catch (error: any) {
    console.warn("Gemini Analyze Product Image Warning:", error?.message || error);
    const friendlyError = getFriendlyAiError(error);
    if (friendlyError.type === 'key_missing' || friendlyError.type === 'key_invalid') {
      throw friendlyError;
    }
    throw new Error(error?.message || friendlyError.message || "इमेज का विश्लेषण करने में त्रुटि हुई। कृपया पुनः प्रयास करें।");
  }
}

const weatherSpeechAudioCache = new Map<string, string>();

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function buildWavBlobUrl(base64Data: string, mimeType?: string): string {
  const rawBytes = base64ToUint8Array(base64Data);
  const isAlreadyWav =
    mimeType?.toLowerCase().includes("wav") ||
    base64Data.startsWith("UklGR"); // "RIFF" header in base64

  if (isAlreadyWav) {
    const ab = new ArrayBuffer(rawBytes.byteLength);
    new Uint8Array(ab).set(rawBytes);
    const blob = new Blob([ab], { type: "audio/wav" });
    return URL.createObjectURL(blob);
  }

  // Wrap headerless 24kHz mono 16-bit PCM with a standard 44-byte RIFF/WAV header
  const sampleRate = 24000;
  const numChannels = 1;
  const bitsPerSample = 16;
  const dataSize = rawBytes.byteLength;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * (bitsPerSample / 8), true);
  view.setUint16(32, numChannels * (bitsPerSample / 8), true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);
  new Uint8Array(buffer, 44).set(rawBytes);

  const blob = new Blob([buffer], { type: "audio/wav" });
  return URL.createObjectURL(blob);
}

/**
 * Generates natural human-like Hindi audio for the Weather Summary card using the farmer's own
 * Gemini API key (zero server cost). Uses the same "Zephyr" voice persona as AI Krishi Call.
 * Returns null cleanly on missing key or any failure so the UI can silently fall back to system TTS.
 */
export async function generateHindiWeatherSpeech(
  spokenText: string,
  userApiKey?: string
): Promise<string | null> {
  const ai = getAI(userApiKey);
  if (!ai) return null;

  const cleanText = spokenText.trim();
  if (!cleanText) return null;

  const cacheKey = `${userApiKey?.slice(-6) || "k"}:${cleanText}`;
  const cachedUrl = weatherSpeechAudioCache.get(cacheKey);
  if (cachedUrl) {
    return cachedUrl;
  }

  const ttsModels = ["gemini-3.8-flash-lite-tts", "gemini-3.8-flash-tts"];

  for (const model of ttsModels) {
    try {
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("TTS_TIMEOUT")), 12000)
      );

      const apiPromise = ai.models.generateContent({
        model,
        contents: [
          {
            role: "user",
            parts: [
              {
                text: cleanText,
                speechMetadata: {
                  style: "Warm, empathetic, natural Indian Hindi narrator speaking clearly and calmly for farmers with smooth natural pauses",
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: "Zephyr" },
            },
          },
        },
      });

      const response = await Promise.race([apiPromise, timeoutPromise]);
      const parts = response?.candidates?.[0]?.content?.parts || [];
      const audioPart = parts.find((p: any) => p?.inlineData?.data);
      const base64Audio = audioPart?.inlineData?.data;
      const mimeType = audioPart?.inlineData?.mimeType;

      if (base64Audio) {
        const wavUrl = buildWavBlobUrl(base64Audio, mimeType);
        if (weatherSpeechAudioCache.size >= 6) {
          const oldestKey = weatherSpeechAudioCache.keys().next().value;
          if (oldestKey) {
            const oldUrl = weatherSpeechAudioCache.get(oldestKey);
            if (oldUrl) URL.revokeObjectURL(oldUrl);
            weatherSpeechAudioCache.delete(oldestKey);
          }
        }
        weatherSpeechAudioCache.set(cacheKey, wavUrl);
        return wavUrl;
      }
    } catch (err: any) {
      console.warn(`[WeatherTTS] ${model} fallback notice:`, err?.message || err);
    }
  }

  return null;
}


