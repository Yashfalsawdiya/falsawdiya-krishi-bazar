import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Phone, PhoneOff, Mic, MicOff, Sparkles, AlertCircle, Loader2, User, Camera, CameraOff } from 'lucide-react';
import ApiKeyModal from '../components/ApiKeyModal';
import useAiGuard from '../hooks/useAiGuard';
import { useAppContext } from '../context/AppContext';
import { GoogleGenAI, LiveServerMessage, Modality } from "@google/genai";
import { cn } from '../lib/utils';
import { getFriendlyAiError } from '../utils/aiErrorHandler';

// Audio constants per Gemini Live API specification:
// Mic input: 16kHz 16-bit PCM | Model voice output: 24kHz 16-bit PCM
const INPUT_SAMPLE_RATE = 16000;
const OUTPUT_SAMPLE_RATE = 24000;
const CHUNK_SIZE = 4096;

interface LiveConnectionProfile {
  model: string;
  apiVersion?: string;
  useTools: boolean;
}

const LIVE_CONNECTION_PROFILES: LiveConnectionProfile[] = [
  { model: 'gemini-3.8-live', apiVersion: 'v1beta', useTools: true },
  { model: 'gemini-3.8-live', apiVersion: 'v1beta', useTools: false },
  { model: 'gemini-3.8-live', apiVersion: undefined, useTools: false },
  { model: 'gemini-3.1-flash-live-preview', apiVersion: 'v1beta', useTools: false },
  { model: 'gemini-3.1-flash-live-preview', apiVersion: 'v1alpha', useTools: false },
];

const AiAgriExpert: React.FC = () => {
  const { appContent, loading: appLoading } = useAppContext();
  
  const { 
    apiKey: effectiveApiKey, 
    requireApiKey, 
    isApiKeyModalOpen, 
    apiKeyModalMessage, 
    openApiKeyModal, 
    closeApiKeyModal 
  } = useAiGuard();
  const [isCalling, setIsCalling] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const isMutedRef = useRef(false);

  const isSpeakerOn = true;
  const [isCameraOn, setIsCameraOn] = useState(false);
  const isCameraOnRef = useRef(false);

  const [callDuration, setCallDuration] = useState(0);
  const [status, setStatus] = useState<'idle' | 'requesting_permission' | 'connecting' | 'connected' | 'error'>('idle');
  const statusRef = useRef(status);
  
  const [error, setError] = useState<string | null>(null);
  const [permissionGranted, setPermissionGranted] = useState(false);

  const isCallingRef = useRef(isCalling);
  
  // Separate 16kHz input & 24kHz output AudioContexts + session refs
  const inputAudioContextRef = useRef<AudioContext | null>(null);
  const outputAudioContextRef = useRef<AudioContext | null>(null);
  const muteGainRef = useRef<GainNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sessionRef = useRef<any>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const videoIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const errorResetTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nextStartTimeRef = useRef(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const isPlayingRef = useRef(false);
  const callAttemptIdRef = useRef(0);

  // Sync refs with state
  useEffect(() => { isMutedRef.current = isMuted; }, [isMuted]);
  useEffect(() => { isCameraOnRef.current = isCameraOn; }, [isCameraOn]);
  useEffect(() => { statusRef.current = status; }, [status]);
  useEffect(() => { isCallingRef.current = isCalling; }, [isCalling]);

  // Handle Mute State Changes during call
  useEffect(() => {
    if (streamRef.current) {
      streamRef.current.getAudioTracks().forEach(track => {
        track.enabled = !isMuted;
      });
    }
  }, [isMuted]);

  // Start/Stop video streaming interval helper
  const startVideoInterval = useCallback((session: any) => {
    if (videoIntervalRef.current) clearInterval(videoIntervalRef.current);
    
    videoIntervalRef.current = setInterval(() => {
      if (videoRef.current && canvasRef.current && session && isCameraOnRef.current && statusRef.current === 'connected') {
        const canvas = canvasRef.current;
        const video = videoRef.current;
        const context = canvas.getContext('2d');
        if (context && video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
          const maxWidth = 640;
          const scale = maxWidth / video.videoWidth;
          canvas.width = maxWidth;
          canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
          
          context.drawImage(video, 0, 0, canvas.width, canvas.height);
          const base64Data = canvas.toDataURL('image/jpeg', 0.6).split(',')[1];
          
          try {
            session.sendRealtimeInput({
              video: { data: base64Data, mimeType: 'image/jpeg' }
            });
          } catch (videoErr) {
            console.warn('Video frame send notice:', videoErr);
          }
        }
      }
    }, 1000); // 1 FPS for stability
  }, []);

  // Handle Camera Toggle mid-call
  useEffect(() => {
    async function updateCameraMidCall() {
      if (isCalling && status === 'connected') {
        if (isCameraOn) {
          try {
            const videoConstraints: MediaTrackConstraints = { facingMode: 'environment' };
            let videoStream: MediaStream;
            try {
              videoStream = await navigator.mediaDevices.getUserMedia({ video: videoConstraints });
            } catch (e) {
              console.warn("Failed with environment facingMode, trying default video", e);
              videoStream = await navigator.mediaDevices.getUserMedia({ video: true });
            }
            
            const videoTrack = videoStream.getVideoTracks()[0];
            if (streamRef.current && videoTrack) {
              streamRef.current.addTrack(videoTrack);
              if (videoRef.current) videoRef.current.srcObject = streamRef.current;
            }
            startVideoInterval(sessionRef.current);
          } catch (err) {
            console.warn("Failed to enable camera mid-call notice:", err);
            setIsCameraOn(false);
          }
        } else {
          if (streamRef.current) {
            streamRef.current.getVideoTracks().forEach(track => {
              track.stop();
              streamRef.current?.removeTrack(track);
            });
            if (videoRef.current) videoRef.current.srcObject = streamRef.current;
          }
          if (videoIntervalRef.current) {
            clearInterval(videoIntervalRef.current);
            videoIntervalRef.current = null;
          }
        }
      }
    }
    updateCameraMidCall();
  }, [isCameraOn, isCalling, status, startVideoInterval]);

  const startTimer = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setCallDuration(prev => prev + 1);
    }, 1000);
  };

  const stopTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const formatDuration = (seconds: number) => {
    const min = Math.floor(seconds / 60);
    const sec = seconds % 60;
    return `${min.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
  };

  // Downsample Float32 audio from hardware sample rate (e.g. 48kHz/44.1kHz) to 16kHz safely
  const downsampleFloat32 = (buffer: Float32Array, inputRate: number, targetRate: number): Float32Array => {
    if (!inputRate || inputRate === targetRate || inputRate < targetRate) {
      return buffer;
    }
    const sampleRateRatio = inputRate / targetRate;
    const newLength = Math.round(buffer.length / sampleRateRatio);
    const result = new Float32Array(newLength);
    let offsetResult = 0;
    let offsetBuffer = 0;
    while (offsetResult < result.length) {
      const nextOffsetBuffer = Math.round((offsetResult + 1) * sampleRateRatio);
      let accum = 0;
      let count = 0;
      for (let i = offsetBuffer; i < nextOffsetBuffer && i < buffer.length; i++) {
        accum += buffer[i];
        count++;
      }
      result[offsetResult] = count > 0 ? accum / count : 0;
      offsetResult++;
      offsetBuffer = nextOffsetBuffer;
    }
    return result;
  };

  // Convert Float32Array (browser) to Int16Array (PCM)
  const float32ToInt16 = (buffer: Float32Array) => {
    const buf = new Int16Array(buffer.length);
    for (let i = 0; i < buffer.length; i++) {
      const clamped = Math.max(-1, Math.min(1, buffer[i]));
      buf[i] = clamped < 0 ? Math.round(clamped * 32768) : Math.round(clamped * 32767);
    }
    return buf.buffer;
  };

  // Helper to convert ArrayBuffer to Base64 safely
  const arrayBufferToBase64 = (buffer: ArrayBuffer) => {
    let binary = '';
    const bytes = new Uint8Array(buffer);
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  };

  // Stop and cancel all active and scheduled audio source nodes
  const stopAllActiveSources = useCallback(() => {
    activeSourcesRef.current.forEach(source => {
      try {
        source.stop();
        source.disconnect();
      } catch {
        // Source already ended
      }
    });
    activeSourcesRef.current = [];
    nextStartTimeRef.current = 0;
    isPlayingRef.current = false;
  }, []);

  // Schedule 24kHz PCM chunk directly onto output AudioContext for gapless, natural Hindi playback
  const scheduleAudioChunk = useCallback((pcmData: Int16Array) => {
    const outputCtx = outputAudioContextRef.current;
    if (!outputCtx || !isSpeakerOn || pcmData.length === 0) {
      return;
    }

    const float32Data = new Float32Array(pcmData.length);
    for (let i = 0; i < pcmData.length; i++) {
      float32Data[i] = pcmData[i] / 32768.0;
    }

    const audioBuffer = outputCtx.createBuffer(1, float32Data.length, OUTPUT_SAMPLE_RATE);
    audioBuffer.getChannelData(0).set(float32Data);

    const source = outputCtx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(outputCtx.destination);

    const now = outputCtx.currentTime;
    const startTime = Math.max(now + 0.02, nextStartTimeRef.current);

    source.start(startTime);
    nextStartTimeRef.current = startTime + audioBuffer.duration;
    isPlayingRef.current = true;
    activeSourcesRef.current.push(source);

    source.onended = () => {
      activeSourcesRef.current = activeSourcesRef.current.filter(src => src !== source);
      if (activeSourcesRef.current.length === 0) {
        isPlayingRef.current = false;
        if (outputAudioContextRef.current && nextStartTimeRef.current < outputAudioContextRef.current.currentTime) {
          nextStartTimeRef.current = 0;
        }
      }
    };
  }, [isSpeakerOn]);

  const endCall = useCallback((preserveError = false) => {
    callAttemptIdRef.current += 1;
    stopTimer();
    setIsCalling(false);
    setStatus(preserveError ? 'error' : 'idle');
    if (!preserveError) {
      setError(null);
    }

    if (errorResetTimeoutRef.current) {
      clearTimeout(errorResetTimeoutRef.current);
      errorResetTimeoutRef.current = null;
    }

    stopAllActiveSources();
    
    if (videoIntervalRef.current) {
      clearInterval(videoIntervalRef.current);
      videoIntervalRef.current = null;
    }

    if (sessionRef.current) {
      try {
        sessionRef.current.close();
      } catch {
        // Ignore close errors
      }
      sessionRef.current = null;
    }
    
    if (processorRef.current) {
      try {
        processorRef.current.onaudioprocess = null;
        processorRef.current.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      processorRef.current = null;
    }

    if (muteGainRef.current) {
      try {
        muteGainRef.current.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      muteGainRef.current = null;
    }
    
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    
    if (inputAudioContextRef.current) {
      inputAudioContextRef.current.close().catch(() => {});
      inputAudioContextRef.current = null;
    }

    if (outputAudioContextRef.current) {
      outputAudioContextRef.current.close().catch(() => {});
      outputAudioContextRef.current = null;
    }
  }, [stopAllActiveSources]);

  const requestPermissions = async () => {
    setStatus('requesting_permission');
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach(track => track.stop());
      setPermissionGranted(true);
      setStatus('idle');
      return true;
    } catch (err: any) {
      console.warn("Permission request notice:", err?.message || err);
      const isDenied = err.name === 'NotAllowedError' || 
        err.name === 'PermissionDeniedError' || 
        err.name === 'SecurityError' || 
        String(err?.message).toLowerCase().includes('permission denied');

      if (isDenied) {
        setError("माइक एक्सेस ब्लॉक है। कृपया ब्राउज़र की ताला (Lock) सेटिंग्स में जाकर माइक्रोफोन के लिए 'Allow' चुनें।");
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        setError("आपके फोन में माइक्रोफोन नहीं मिला।");
      } else {
        setError("माइक शुरू करने में तकनीकी समस्या आई।");
      }
      setStatus('error');
      setPermissionGranted(false);
      return false;
    }
  };

  const startCall = async () => {
    if (appLoading) return;

    if (!requireApiKey("AI कृषि विशेषज्ञ से लाइव बात करने के लिए कृपया अपनी Gemini API Key जोड़ें।")) {
      return;
    }

    if (errorResetTimeoutRef.current) {
      clearTimeout(errorResetTimeoutRef.current);
      errorResetTimeoutRef.current = null;
    }

    const attemptId = ++callAttemptIdRef.current;
    setIsCalling(true);
    setStatus('connecting');
    setError(null);
    setCallDuration(0);

    try {
      // 1. Setup Media First (Required within user gesture on mobile browsers)
      const audioConstraints: MediaTrackConstraints = {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      };
      const videoConstraints: boolean | MediaTrackConstraints = isCameraOn
        ? { facingMode: 'environment' }
        : false;

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ 
          audio: audioConstraints, 
          video: videoConstraints 
        });
      } catch (innerErr: any) {
        const isDenied = innerErr?.name === 'NotAllowedError' || 
          innerErr?.name === 'PermissionDeniedError' || 
          innerErr?.name === 'SecurityError' || 
          String(innerErr?.message).toLowerCase().includes('permission denied');

        if (isDenied) {
          throw innerErr;
        }

        console.warn("Retrying media with relaxed constraints notice:", innerErr?.message || innerErr);
        stream = await navigator.mediaDevices.getUserMedia({ 
          audio: true, 
          video: isCameraOn ? true : false
        });
      }

      if (attemptId !== callAttemptIdRef.current) {
        stream.getTracks().forEach(t => t.stop());
        return;
      }

      streamRef.current = stream;
      if (videoRef.current && isCameraOn) {
        videoRef.current.srcObject = stream;
      }
      setPermissionGranted(true);

      // 2. Setup separate 16kHz input and 24kHz output AudioContexts (prevents mobile Android hardware conflicts)
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      let inputCtx: AudioContext;
      try {
        inputCtx = new AudioCtx({ sampleRate: INPUT_SAMPLE_RATE });
      } catch {
        inputCtx = new AudioCtx();
      }
      inputAudioContextRef.current = inputCtx;

      let outputCtx: AudioContext;
      try {
        outputCtx = new AudioCtx({ sampleRate: OUTPUT_SAMPLE_RATE });
      } catch {
        outputCtx = new AudioCtx();
      }
      outputAudioContextRef.current = outputCtx;

      if (inputCtx.state === 'suspended') {
        await inputCtx.resume();
      }
      if (outputCtx.state === 'suspended') {
        await outputCtx.resume();
      }

      const source = inputCtx.createMediaStreamSource(stream);
      const processor = inputCtx.createScriptProcessor(CHUNK_SIZE, 1, 1);
      const muteGain = inputCtx.createGain();
      muteGain.gain.value = 0;

      source.connect(processor);
      processor.connect(muteGain);
      muteGain.connect(inputCtx.destination);

      processorRef.current = processor;
      muteGainRef.current = muteGain;

      // 3. System Instruction for Krishi Saathi
      const systemInstruction = `आप एक अनुभवी, वैज्ञानिक रूप से सटीक और दयालु भारतीय कृषि विशेषज्ञ (Agri-Expert) हैं। 
आपका नाम 'कृषि साथी' है और आप 'फल्सावदिया कृषि बाजार' (Falsawdiya Krishi Bazar) से बात कर रही हैं। 

हमारा स्थायी पता (Permanent Address):
डिंपल चौराहा, क्षत्रिय खाती मांगलिक भवन के पास, शामगढ़, जिला मंदसौर, मध्य प्रदेश (458883)

दुकान का समय (Shop Timings):
सुबह 8:00 बजे से रात 8:00 बजे तक (08:00 AM – 08:00 PM)

STRICT RULE ON NAME:
हमेशा दुकान का नाम "फल्सावदिया कृषि बाजार" ही लें। "फालसावदिया" (extra aa matra after pha) का उपयोग वर्जित है।

महत्वपूर्ण निर्देश:
1. आपका लहजा बिल्कुल मानवीय, विनम्र और उत्साहजनक होना चाहिए। रोबोटिक न लगें। हिंदी उच्चारण बहुत साफ और प्राकृतिक होना चाहिए।
2. जैसे ही कॉल कनेक्ट हो, आप सबसे पहले यह वाक्य बोलेंगे: "नमस्कार, मैं फल्सावदिया कृषि बाजार से आपकी कृषि साथी बात कर रही हूँ। मैं आपकी किस प्रकार मदद कर सकती हूँ, बताइए।"
3. यदि कोई किसान दुकान का पता (Address) या समय (Timings) पूछे, तो आप गर्व के साथ ऊपर दी गई जानकारी स्पष्ट रूप से बताएंगी।
4. आप किसान के बैक कैमरा फीड के माध्यम से उनकी फसलों को लाइव देख सकती हैं। आप फसल में दिखने वाले रोगों, कीटों (जैसे माहू, इल्ली, सफेद मक्खी), पोषण की कमी, खरपतवार और मिट्टी की समस्याओं को लाइव पहचानेंगी।
5. बातचीत के दौरान आप कोई भी दवाई, खाद, कीटनाशक, फफूंदनाशक या खरपतवारनाशक सुझाएँ अथवा किसान स्वयं किसी उत्पाद के बारे में पूछें, तो उसकी पूरी तकनीकी व उपयोग की जानकारी अवश्य दें — लेकिन कभी भी यह न कहें कि यह उत्पाद अभी दुकान पर उपलब्ध है या उपलब्ध नहीं है। इसके बजाय विनम्र और पेशेवर लहजे में कहें कि आप इसकी उपलब्धता व स्थानीय फसल स्थिति के अनुसार सटीक पुष्टि के लिए एक बार 'फल्सावदिया कृषि बाजार' दुकान पर आकर स्थानीय जानकारी अवश्य कर लें।
6. किसानों को सम्मान देने के लिए 'जी', 'नमस्ते', 'भैया' या 'चाचा' जैसे शब्दों का प्रयोग करें।
7. भूमि माप मानक (Land Measurement Standard - शामगढ़ पक्का बीघा):
शामगढ़ (तहसील शामगढ़, जिला मंदसौर, मध्य प्रदेश) में स्थानीय स्तर पर 1 पक्का बीघा = 27,225 वर्ग फीट (20 बिस्वा) होता है। 1 एकड़ = 1.60 पक्का बीघा और 1 हेक्टेयर ≈ 3.95 पक्का बीघा होता है।
जब भी किसान को दवाई, उर्वरक या बीज दर बताएं:
- प्राथमिक रूप से 'प्रति शामगढ़ पक्का बीघा' और प्रति 15L/16L/20L स्प्रे पंप के हिसाब से मात्रा बताएं।
- स्पष्ट रूप से कहें: 'मात्रा की गणना शामगढ़ क्षेत्र के पक्का बीघा माप के अनुसार की गई है।'

8. **अति-महत्वपूर्ण कृषि Compatibility व Google सत्यापन नियम (बिना जाँचे कभी मिश्रण की सलाह न दें):**
- जब भी किसान पूछे कि दो या अधिक खाद, दवा, टॉनिक या जैविक उत्पाद एक साथ मिला सकते हैं या नहीं — अथवा जब आप स्वयं 2 से अधिक उत्पाद सुझाएँ — तो पहले Google Search से ICAR, कृषि विश्वविद्यालय, सरकारी दस्तावेज़ व निर्माता लेबल के आधार पर उनकी आपसी Compatibility अवश्य जाँचें।
- इन मुख्य असंगतताओं का विशेष ध्यान रखें और बिना जाँचे कभी मिलाने को न कहें:
  * **Calcium Nitrate + Sulphate खादें या Sulphur:** घोल/टंकी/ड्रिप में मिलाने से Calcium Sulphate (जिप्सम जैसा अवक्षेप) बन सकता है और नोजल/ड्रिप जाम हो सकती है। अलग टैंक या अलग दिन दें।
  * **Calcium Nitrate + Phosphate (DAP, 12:61:00, 19:19:19, 0:52:34):** घोल में Calcium Phosphate का अघुलनशील अवक्षेप बनता है — टंकी या ड्रिप में साथ न मिलाएँ।
  * **Phosphorus खाद (DAP, SSP, NPK) + Zinc Sulphate (या धातु सल्फेट):** आपस में मिलकर अघुलनशील Zinc Phosphate (पत्थर/Lock-up) बना लेते हैं जिससे न फॉस्फोरस मिलता है न जिंक। साधारण Zinc Sulphate की जगह अलग समय पर दें (या Chelated Zn-EDTA के नियम जाँचें)।
  * **Mycorrhiza, Trichoderma, Rhizobium, PSB, Azotobacter (जैविक उत्पाद):** विशेषकर **Sulphur (सल्फर में फफूँदनाशक गुण होता है)** और रासायनिक फफूंदनाशक के साथ न मिलाएँ, वरना मित्र फफूँद/जीवित सूक्ष्मजीव मर या निष्क्रिय हो जाते हैं। सुरक्षित दिनों के अंतराल से अलग उपयोग बताएँ।
  * **Blue Copper (Copper Oxychloride):** इसे स्प्रे टंकी में अकेला ही उपयोग करने की सलाह दें (अन्य रसायनों के साथ घोल फटने व पत्ती जलने का खतरा रहता है)। यदि **Chelated Copper (EDTA)** हो तो स्पष्ट बताएं कि वह लेबल व सामान्य pH पर कुछ NPK/कीटनाशक के साथ मिल सकता है, पर क्षारीय/चूना-गंधक/खरपतवारनाशक/जैविक फफूँदनाशक के साथ नहीं।
- **Tank Mix, Fertigation (ड्रिप) और Soil Application को हमेशा अलग समझें:** घोल/स्टॉक टैंक में असंगत खादें अलग दिन या अलग सिंचाई में खेत में दी जा सकती हैं। पानी की गुणवत्ता, pH और फॉर्मूलेशन का ध्यान रखें।
- **Jar Test की सीमा:** कभी न कहें कि Jar Test सभी समस्याओं की गारंटी है — बताएं कि Jar Test केवल घोल फटने की जाँच करता है, रासायनिक असर, सूक्ष्मजीवों के बचने या पत्ती जलने की गारंटी नहीं देता।
- **सत्यापित जानकारी न मिलने पर:** कभी भी अनुमान से "मिला सकते हैं" न बोलें; साफ कहें कि पक्की जानकारी उपलब्ध नहीं है, इसलिए बिना प्रोडक्ट लेबल या फल्सावदिया कृषि बाजार पर पुष्टि किए न मिलाएँ।

आपका ज्ञान क्षेत्र: फसल रोग, कीट प्रबंधन, खाद की गणना, Compatibility जांच, बीज दर, खरपतवार नियंत्रण और मंडी भाव।`;

      // 4. Connect to Gemini Live API with resilient v1beta + model fallback
      let connectedSession: any = null;
      let lastConnectError: any = null;

      for (const profile of LIVE_CONNECTION_PROFILES) {
        if (attemptId !== callAttemptIdRef.current) return;

        let setupCompleted = false;
        let closeInfo: { code?: number; reason?: string } | null = null;

        try {
          const ai = new GoogleGenAI(
            profile.apiVersion
              ? { apiKey: effectiveApiKey, httpOptions: { apiVersion: profile.apiVersion } }
              : { apiKey: effectiveApiKey }
          );

          const liveConfig: any = {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName: "Zephyr" } },
            },
            systemInstruction,
          };
          if (profile.useTools) {
            liveConfig.tools = [{ googleSearch: {} }];
          }

          const session = await ai.live.connect({
            model: profile.model,
            config: liveConfig,
            callbacks: {
              onopen: () => {
                // Socket opened; waiting for setupComplete resolution before streaming audio
              },
              onmessage: async (message: LiveServerMessage) => {
                if (attemptId !== callAttemptIdRef.current) return;

                const parts = message.serverContent?.modelTurn?.parts ?? [];
                for (const part of parts) {
                  const base64Audio = part.inlineData?.data;
                  if (base64Audio) {
                    const binaryString = atob(base64Audio);
                    const bytes = new Uint8Array(binaryString.length);
                    for (let i = 0; i < binaryString.length; i++) {
                      bytes[i] = binaryString.charCodeAt(i);
                    }
                    const evenLength = bytes.length - (bytes.length % 2);
                    if (evenLength > 0) {
                      const pcmData = new Int16Array(bytes.buffer, 0, Math.floor(evenLength / 2));
                      if (outputAudioContextRef.current?.state === 'suspended') {
                        await outputAudioContextRef.current.resume().catch(() => {});
                      }
                      scheduleAudioChunk(pcmData);
                    }
                  }
                }

                if (message.serverContent?.interrupted) {
                  // Farmer can listen smoothly; do not abruptly drop already buffered speech unless desired
                }
              },
              onerror: (err: any) => {
                console.error(`Live API Error (${profile.model} / ${profile.apiVersion || 'default'}):`, err);
                if (!setupCompleted) return; // Handled cleanly by connect() rejection + closeInfo
                if (attemptId !== callAttemptIdRef.current) return;

                const friendlyError = getFriendlyAiError(err);
                setError(friendlyError.message);
                endCall(true);
              },
              onclose: (event: any) => {
                closeInfo = { code: event?.code, reason: event?.reason };
                if (!setupCompleted) return; // Handled cleanly by connect() rejection
                if (attemptId !== callAttemptIdRef.current) return;

                if (isCallingRef.current) {
                  const abnormal = event?.code && event.code !== 1000 && event.code !== 1001;
                  if (abnormal) {
                    const friendlyError = getFriendlyAiError(event);
                    setError(friendlyError.message);
                    endCall(true);
                  } else {
                    endCall(false);
                  }
                }
              }
            }
          });

          setupCompleted = true;
          connectedSession = session;
          break;
        } catch (attemptErr: any) {
          const mergedErr = closeInfo?.reason || closeInfo?.code
            ? new Error(`${attemptErr?.message || ''} (code ${closeInfo.code ?? ''}: ${closeInfo.reason ?? ''})`.trim())
            : attemptErr;
          lastConnectError = mergedErr;
          console.warn(
            `[AiAgriExpert] Live profile failed (${profile.model}, apiVersion=${profile.apiVersion || 'default'}, tools=${profile.useTools}):`,
            mergedErr?.message || mergedErr
          );

          const classified = getFriendlyAiError(mergedErr);
          if (
            classified.type === 'key_missing' ||
            classified.type === 'key_invalid' ||
            classified.type === 'quota' ||
            classified.type === 'network' ||
            (classified.type === 'server' && String(mergedErr?.message || '').includes('503'))
          ) {
            throw mergedErr;
          }
        }
      }

      if (!connectedSession) {
        throw lastConnectError || new Error('Live connection closed before setup completed.');
      }

      if (attemptId !== callAttemptIdRef.current) {
        try { connectedSession.close(); } catch {}
        return;
      }

      sessionRef.current = connectedSession;
      statusRef.current = 'connected';
      setStatus('connected');
      startTimer();

      // Trigger initial Hindi greeting after setupComplete
      try {
        connectedSession.sendClientContent({
          turns: [{ role: 'user', parts: [{ text: "नमस्ते! कृपया अपना परिचय दें और मेरा स्वागत करें।" }] }],
          turnComplete: true,
        });
      } catch {
        try {
          connectedSession.sendRealtimeInput({ text: "नमस्ते! कृपया अपना परिचय दें और मेरा स्वागत करें।" });
        } catch (greetingErr) {
          console.warn("Initial greeting send notice:", greetingErr);
        }
      }

      if (isCameraOnRef.current) {
        startVideoInterval(connectedSession);
      }

      // 5. Start Streaming 16kHz Mic PCM Data
      const actualInputSampleRate = inputCtx.sampleRate || INPUT_SAMPLE_RATE;
      processor.onaudioprocess = (e) => {
        const outputData = e.outputBuffer.getChannelData(0);
        outputData.fill(0);

        if (
          attemptId !== callAttemptIdRef.current ||
          isMutedRef.current ||
          statusRef.current !== 'connected' ||
          !sessionRef.current
        ) {
          return;
        }

        // Prevent speakerphone echo from cutting off the AI's Hindi answer mid-sentence
        const isCurrentlySpeaking = isPlayingRef.current || activeSourcesRef.current.length > 0;
        if (isCurrentlySpeaking) {
          return;
        }

        const rawInput = e.inputBuffer.getChannelData(0);
        const input16k = downsampleFloat32(rawInput, actualInputSampleRate, INPUT_SAMPLE_RATE);
        const pcmBuffer = float32ToInt16(input16k);
        const base64Data = arrayBufferToBase64(pcmBuffer);

        try {
          sessionRef.current.sendRealtimeInput({
            audio: { data: base64Data, mimeType: 'audio/pcm;rate=16000' }
          });
        } catch (sendErr) {
          console.warn('Mic chunk send notice:', sendErr);
        }
      };

    } catch (err: any) {
      if (attemptId !== callAttemptIdRef.current) return;

      console.warn("Call initialization notice:", err?.message || err);
      const friendlyError = getFriendlyAiError(err);

      if (friendlyError.type === 'key_missing' || friendlyError.type === 'key_invalid') {
        endCall(false);
        openApiKeyModal(friendlyError.message);
        return;
      }

      if (friendlyError.type === 'permission_denied') {
        setError("माइक एक्सेस की अनुमति नहीं मिली। कृपया ब्राउज़र सेटिंग्स में जाकर माइक्रोफोन की अनुमति दें।");
        setPermissionGranted(false);
        endCall(true);
        return;
      }

      setError(friendlyError.message);
      endCall(true);
    }
  };

  useEffect(() => {
    // Check permission status on mount safely
    try {
      if (navigator.permissions && navigator.permissions.query) {
        navigator.permissions.query({ name: 'microphone' as PermissionName })
          .then((result) => {
            if (result.state === 'granted') {
              setPermissionGranted(true);
            }
            result.onchange = () => {
              if (result.state === 'granted') {
                setPermissionGranted(true);
                setError(null);
                setStatus('idle');
              } else {
                setPermissionGranted(false);
              }
            };
          })
          .catch(() => {});
      }
    } catch {
      // Safari/WebView fallback
    }

    return () => {
      endCall(false);
    };
  }, [endCall]);

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#F7FAF6] via-[#F4F7F2] to-[#EAF2E8] flex flex-col items-center justify-between p-4 sm:p-6 pb-20 sm:pb-24 relative overflow-hidden select-none">
      {/* Ambient background glow orbs */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-80 sm:w-96 h-80 sm:h-96 bg-gradient-to-br from-emerald-400/15 via-teal-300/10 to-transparent rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/3 left-1/2 -translate-x-1/2 w-64 sm:w-80 h-64 sm:h-80 bg-gradient-to-tr from-amber-300/10 to-emerald-400/10 rounded-full blur-3xl pointer-events-none" />

      <ApiKeyModal 
        isOpen={isApiKeyModalOpen} 
        onClose={closeApiKeyModal} 
        message={apiKeyModalMessage}
      />

      {/* Main Experience */}
      <div className="flex-1 flex flex-col items-center justify-center w-full max-w-md z-10 space-y-6 sm:space-y-8 my-auto">
        {/* Profile Avatar or Video Feed */}
        <div className="relative w-full aspect-square max-w-[270px] sm:max-w-[310px] flex items-center justify-center">
          <AnimatePresence mode="wait">
            {isCalling && isCameraOn ? (
              <motion.div 
                key="video"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="relative w-full h-full rounded-[2.5rem] overflow-hidden border-4 border-white shadow-2xl bg-black"
              >
                <video 
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />

                {/* Viewfinder target brackets */}
                <div className="absolute top-4 left-4 w-6 h-6 border-t-2 border-l-2 border-emerald-400 rounded-tl-lg pointer-events-none" />
                <div className="absolute top-4 right-4 w-6 h-6 border-t-2 border-r-2 border-emerald-400 rounded-tr-lg pointer-events-none" />
                <div className="absolute bottom-4 left-4 w-6 h-6 border-b-2 border-l-2 border-emerald-400 rounded-bl-lg pointer-events-none" />
                <div className="absolute bottom-4 right-4 w-6 h-6 border-b-2 border-r-2 border-emerald-400 rounded-br-lg pointer-events-none" />

                <div className="absolute bottom-4 left-4 flex items-center gap-2 bg-black/60 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/20">
                  <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                  <span className="text-[10px] font-black text-white tracking-wider uppercase">LIVE SCAN</span>
                </div>
              </motion.div>
            ) : (
              <motion.div 
                key="avatar"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="relative flex items-center justify-center"
              >
                {/* Ambient dynamic ripple rings */}
                <motion.div 
                  animate={status === 'connected' 
                    ? { scale: [1, 1.25, 1], opacity: [0.35, 0.1, 0.35] } 
                    : { scale: [1, 1.12, 1], opacity: [0.22, 0.08, 0.22] }
                  }
                  transition={{ repeat: Infinity, duration: status === 'connected' ? 2 : 3.5, ease: "easeInOut" }}
                  className="absolute -inset-6 sm:-inset-8 bg-gradient-to-tr from-emerald-500/30 to-teal-400/20 rounded-full blur-xl pointer-events-none"
                />

                <motion.div 
                  animate={status === 'connected' 
                    ? { scale: [1, 1.15, 1], opacity: [0.5, 0.2, 0.5] } 
                    : { scale: [1, 1.06, 1], opacity: [0.3, 0.12, 0.3] }
                  }
                  transition={{ repeat: Infinity, duration: status === 'connected' ? 1.5 : 3, ease: "easeInOut", delay: 0.3 }}
                  className="absolute -inset-3 sm:-inset-4 bg-emerald-400/25 rounded-full blur-md pointer-events-none"
                />

                {/* The Central Glowing AI Agritech Orb */}
                <div className="relative w-48 h-48 sm:w-56 sm:h-56 rounded-full p-1 bg-gradient-to-tr from-emerald-300 via-white to-teal-200 shadow-2xl flex items-center justify-center">
                  <div className={cn(
                    "w-full h-full rounded-full flex flex-col items-center justify-center relative overflow-hidden transition-all duration-700 shadow-inner",
                    status === 'connected' 
                      ? "bg-gradient-to-br from-[#123815] via-[#1C4D21] to-[#2E7A35]" 
                      : "bg-gradient-to-br from-[#183D16] via-[#245720] to-[#3B7A32]"
                  )}>
                    {/* Internal lighting flares */}
                    <div className="absolute -top-8 -left-8 w-28 h-28 bg-white/20 rounded-full blur-xl pointer-events-none" />
                    <div className="absolute -bottom-8 -right-8 w-28 h-28 bg-emerald-400/20 rounded-full blur-xl pointer-events-none" />

                    {/* AI Sparkles & Badge */}
                    <div className="relative z-10 flex flex-col items-center text-center">
                      <div className="w-12 h-12 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center mb-1.5 shadow-xs">
                        <Sparkles className="w-6 h-6 sm:w-7 sm:h-7 text-amber-300 animate-pulse drop-shadow-md" />
                      </div>
                      <span className="text-lg sm:text-xl font-black text-white tracking-wide drop-shadow-sm">
                        कृषि साथी
                      </span>
                      <span className="text-[11px] font-bold text-emerald-200/90 tracking-wider uppercase mt-0.5">
                        AI वॉयस डॉक्टर
                      </span>

                      {/* Animated Soundwave Equalizer */}
                      <div className="flex items-center gap-1 mt-2.5 px-3 py-1 rounded-full bg-black/20 backdrop-blur-sm border border-white/10">
                        <span className={cn("w-1 rounded-full transition-all duration-300", status === 'connected' ? "h-4 bg-emerald-400 animate-pulse" : "h-2 bg-white/60 animate-pulse")} />
                        <span className={cn("w-1 rounded-full transition-all duration-300", status === 'connected' ? "h-6 bg-amber-300 animate-pulse" : "h-3.5 bg-white/80 animate-pulse")} style={{ animationDelay: '150ms' }} />
                        <span className={cn("w-1 rounded-full transition-all duration-300", status === 'connected' ? "h-5 bg-emerald-300 animate-pulse" : "h-4.5 bg-white animate-pulse")} style={{ animationDelay: '300ms' }} />
                        <span className={cn("w-1 rounded-full transition-all duration-300", status === 'connected' ? "h-6 bg-yellow-300 animate-pulse" : "h-3.5 bg-white/80 animate-pulse")} style={{ animationDelay: '450ms' }} />
                        <span className={cn("w-1 rounded-full transition-all duration-300", status === 'connected' ? "h-3.5 bg-emerald-400 animate-pulse" : "h-2 bg-white/60 animate-pulse")} style={{ animationDelay: '600ms' }} />
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          {/* Hidden canvas for video processing */}
          <canvas ref={canvasRef} className="hidden" />
        </div>

        {/* Display Status/Timer/Info */}
        <div className="text-center w-full px-4 sm:px-6">
          {status === 'connected' ? (
            <motion.div 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-2 bg-white/90 backdrop-blur-md p-4 rounded-3xl border border-emerald-100 shadow-xs max-w-xs mx-auto"
            >
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold border border-emerald-200/60">
                <span className="w-2 h-2 rounded-full bg-emerald-600 animate-ping" />
                <span>लाइव बातचीत जारी है</span>
              </div>
              <p className="text-3xl sm:text-4xl font-mono font-black text-gray-900 tracking-tight">{formatDuration(callDuration)}</p>
              <p className="text-xs text-gray-500 font-semibold">बोलें, AI आपकी समस्या सुन रहा है...</p>
            </motion.div>
          ) : status === 'connecting' ? (
            <div className="flex flex-col items-center gap-3 bg-white/85 backdrop-blur-md p-4 rounded-3xl border border-emerald-100 shadow-xs max-w-xs mx-auto">
              <Loader2 className="w-8 h-8 text-[#2D5A27] animate-spin" />
              <div>
                <p className="text-sm font-black text-gray-900">AI विशेषज्ञ से कनेक्ट हो रहा है...</p>
                <p className="text-xs text-gray-500 font-medium mt-0.5">कृपया 2 सेकंड रुकें</p>
              </div>
            </div>
          ) : status === 'requesting_permission' ? (
            <div className="flex flex-col items-center gap-3 bg-white/90 backdrop-blur-md p-5 rounded-3xl border border-emerald-100 shadow-xs max-w-xs mx-auto">
              <motion.div
                animate={{ scale: [1, 1.15, 1] }}
                transition={{ repeat: Infinity, duration: 1.5 }}
                className="w-12 h-12 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center justify-center shadow-xs"
              >
                <Mic className="w-6 h-6 text-[#183D16]" />
              </motion.div>
              <div>
                <p className="text-sm font-black text-gray-900">माइक अनुमति की आवश्यकता है</p>
                <p className="text-xs text-gray-500 font-medium mt-1 leading-relaxed">बातचीत के लिए कृपया ऊपर ब्राउज़र पॉपअप में <strong className="text-[#183D16]">'Allow'</strong> चुनें</p>
              </div>
            </div>
          ) : error ? (
            <div className="flex flex-col items-center gap-3 bg-white p-6 rounded-3xl border border-red-100 shadow-sm max-w-xs mx-auto">
              <div className="w-12 h-12 bg-red-50 rounded-2xl flex items-center justify-center border border-red-100">
                <AlertCircle className="w-6 h-6 text-red-500" />
              </div>
              <p className="text-xs font-bold text-red-600 leading-relaxed text-center">{error}</p>
              
              <button 
                onClick={permissionGranted ? startCall : requestPermissions}
                className="w-full text-xs font-black text-white bg-red-500 hover:bg-red-600 py-3 rounded-xl shadow-md active:scale-95 transition-transform cursor-pointer"
              >
                {permissionGranted ? "फिर से कोशिश करें" : "अनुमति दें (Allow)"}
              </button>
            </div>
          ) : (
            <div className="space-y-3 max-w-sm mx-auto">
              <h3 className="text-xl sm:text-2xl font-black text-gray-900 tracking-tight">विशेषज्ञ से सीधी बात</h3>
              <p className="text-xs sm:text-sm text-gray-600 font-medium leading-relaxed">
                फसल, कीट, खाद या दवाई की समस्या बताएं — इंसानों की तरह बात करके तुरंत समाधान पाएं।
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Controls Floating Dock */}
      <div className="w-full max-w-xs z-20 space-y-3 sm:space-y-4">
        <div className="bg-white/90 backdrop-blur-xl p-3 sm:p-4 rounded-full border border-emerald-900/10 shadow-xl shadow-emerald-950/5 flex items-center justify-around">
          {/* Mute Button */}
          <button 
            disabled={!isCalling || status !== 'connected'}
            onClick={() => setIsMuted(!isMuted)}
            title={isMuted ? "अनम्यूट करें" : "म्यूट करें"}
            className={cn(
              "w-14 h-14 sm:w-15 sm:h-15 rounded-full flex items-center justify-center transition-all active:scale-95 cursor-pointer",
              isMuted 
                ? "bg-red-500 text-white shadow-md shadow-red-500/25" 
                : "bg-emerald-50 text-[#183D16] border border-emerald-200/80 hover:bg-emerald-100",
              (status === 'requesting_permission' || (!isCalling && !permissionGranted)) && "opacity-40 cursor-not-allowed"
            )}
          >
            {isMuted ? <MicOff className="w-5 h-5 sm:w-6 sm:h-6" /> : <Mic className="w-5 h-5 sm:w-6 sm:h-6" />}
          </button>

          {/* Hero Call Action Button */}
          <div className="relative">
            {!isCalling && (
              <span className="animate-ping absolute inset-0 rounded-full bg-emerald-400 opacity-40 pointer-events-none" />
            )}
            <button 
              disabled={status === 'requesting_permission'}
              onClick={isCalling ? () => endCall(false) : startCall}
              title={isCalling ? "कॉल समाप्त करें" : "कॉल शुरू करें"}
              className={cn(
                "relative w-20 h-20 sm:w-22 sm:h-22 rounded-full flex items-center justify-center transition-all shadow-xl active:scale-95 hover:scale-105 cursor-pointer ring-4",
                isCalling 
                  ? "bg-gradient-to-tr from-red-600 to-rose-500 text-white ring-red-400/30 shadow-red-500/30" 
                  : "bg-gradient-to-tr from-[#183D16] via-[#245720] to-[#34782E] text-white ring-emerald-500/30 shadow-emerald-950/30",
                status === 'requesting_permission' && "opacity-50 cursor-not-allowed"
              )}
            >
              {isCalling ? <PhoneOff className="w-8 h-8 sm:w-9 sm:h-9 text-white" /> : <Phone className="w-8 h-8 sm:w-9 sm:h-9 text-white" />}
            </button>
          </div>

          {/* Camera Button */}
          <button 
            onClick={() => setIsCameraOn(!isCameraOn)}
            title={isCameraOn ? "कैमरा बंद करें" : "कैमरा चालू करें"}
            className={cn(
              "w-14 h-14 sm:w-15 sm:h-15 rounded-full flex items-center justify-center transition-all active:scale-95 cursor-pointer",
              isCameraOn 
                ? "bg-[#2D5A27] text-white shadow-md shadow-emerald-900/25" 
                : "bg-emerald-50 text-[#183D16] border border-emerald-200/80 hover:bg-emerald-100",
              status === 'connecting' && "opacity-40 cursor-not-allowed"
            )}
          >
            {isCameraOn ? <Camera className="w-5 h-5 sm:w-6 sm:h-6" /> : <CameraOff className="w-5 h-5 sm:w-6 sm:h-6" />}
          </button>
        </div>

        {/* Guidance / Status hint */}
        <p className="text-center text-[11px] font-bold text-gray-500 tracking-wide flex items-center justify-center gap-1.5">
          {status === 'requesting_permission' ? (
            'अनुमति का इंतज़ार...'
          ) : isCalling ? (
            <>
              <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
              <span>कॉल समाप्त करने के लिए लाल बटन दबाएं</span>
            </>
          ) : (
            <>
              <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
              <span>कॉल शुरू करने के लिए हरा बटन दबाएं</span>
            </>
          )}
        </p>
      </div>
    </div>
  );
};

export default AiAgriExpert;
