import React, { useEffect, useState, useMemo, useRef } from 'react';
import { motion } from 'motion/react';
import { useAppContext } from '../context/AppContext';
import { useCart } from '../context/CartContext';
import { CloudSun, ArrowRight, Phone, ShoppingBag, Sprout, Youtube, Play, ExternalLink, Loader2, Calendar, MapPin, TrendingUp, Landmark, Key, Sparkles, Send, Tag, X as CloseIcon, BookOpen, Info, ChevronRight, ChevronLeft, ShieldCheck, FileText, RotateCcw, AlertTriangle, PhoneCall, ShieldAlert, EyeOff, Award, Facebook, Instagram, Plus, MessageCircle, Wheat, Copy, Check, Store, Clock } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import useEmblaCarousel from 'embla-carousel-react';
import Autoplay from 'embla-carousel-autoplay';
import { fetchWeather, WeatherData } from '../services/weatherService';
import { fetchMandiBhav, MandiData } from '../services/mandiService';
import { getDynamicAdvice, askAiQuestion, KrishiChatTurn, KrishiChatSource, KrishiVerificationStatus } from '../services/gemini';
import ApiKeyModal from '../components/ApiKeyModal';
import useAiGuard from '../hooks/useAiGuard';
import { AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';
import { 
  useDeviceType, 
  normalizeDeviceBanners, 
  getActiveBannersForDevice 
} from '../utils/deviceBanners';
import {
  normalizeVideos,
  resolveVideoThumbnail,
  extractYouTubeVideoId,
  getCachedVideoFeed,
  sanitizeSyncedVideos,
  sortHomeFeaturedVideos,
} from '../utils/youtubeUtils';
import { DeviceBanner, YouTubeVideoItem } from '../types';
import { sortCategoriesByOrder } from '../utils/categoryUtils';
import { useFeatureToggle } from '../hooks/useFeatureToggle';
import { formatHindiDate } from '../lib/dateUtils';
import { withCdnEpoch } from '../utils/cdnCacheBuster';

const BANNERS = [
  {
    id: 1,
    image: '',
    title: 'खाद और बीज पर भारी छूट!',
    subtitle: 'सीमित समय के लिए ऑफर'
  },
  {
    id: 2,
    image: '',
    title: 'नई किस्म के सोयाबीन बीज',
    subtitle: 'अधिक पैदावार की गारंटी'
  },
  {
    id: 3,
    image: '',
    title: 'फसल सुरक्षा समाधान',
    subtitle: 'बेहतरीन कीटनाशक उपलब्ध'
  }
];

const VIDEOS = [
  {
    id: 'v1',
    title: { hi: 'आधुनिक खेती की जानकारी', en: 'Modern Farming Methods & Guidance' },
    videoId: '9-3-P4mXG3A',
    thumbnail: ''
  },
  {
    id: 'v2',
    title: { hi: 'मिट्टी परीक्षण कैसे करें', en: 'How to Do Soil Testing' },
    videoId: '6Z_L2v_p-m8',
    thumbnail: ''
  },
  {
    id: 'v3',
    title: { hi: 'जैविक खाद बनाने की विधि', en: 'How to Make Organic Fertilizer' },
    videoId: 'dQw4w9WgXcQ',
    thumbnail: ''
  }
];

const PARTNERS = [
  "Bayer", "Syngenta", "UPL", "PI Industries", "Dhanuka", "IFFCO", "Rallis India", "Corteva", "FMC India", "Sumitomo",
  "BASF", "Coromandel", "Chambal", "Crystal", "Indo Gulf", "Adama India", "Kaveri Seeds", "Godrej", "Nuziveedu", "Bharat Rasayan"
];

import { MONTHLY_TIPS } from '../data/seasonalTips';

import ImageZoomModal from '../components/ImageZoomModal';
import ProductDetailModal from '../components/ProductDetailModal';
import FeaturedProductCard from '../components/FeaturedProductCard';
import SmartImage from '../components/SmartImage';
import { Product, ImageSource } from '../types';

const translateText = (field: any): string => {
  if (!field) return '';
  if (typeof field === 'string') return field;
  return field.hi || field.en || '';
};

interface KrishiChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  verificationStatus?: KrishiVerificationStatus;
  sources?: KrishiChatSource[];
  isStreaming?: boolean;
  isError?: boolean;
  retryQuestion?: string;
}

const renderInlineBold = (text: string): React.ReactNode => {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-bold text-[#243B1F]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part.replace(/\*\*/g, '')}</React.Fragment>;
  });
};

const FormattedAiChatText: React.FC<{ text: string }> = ({ text }) => {
  const lines = text.replace(/\r\n/g, '\n').split('\n');

  return (
    <div className="space-y-1.5 text-sm text-[#4A3728] leading-relaxed">
      {lines.map((rawLine, index) => {
        const line = rawLine.trim();

        if (!line) {
          return <div key={index} className="h-1" />;
        }

        if (/^(-{3,}|\*{3,})$/.test(line)) {
          return <hr key={index} className="border-[#E2DCD0] my-2" />;
        }

        const headingMatch = line.match(/^(#{1,4})\s+(.*)$/);
        if (headingMatch) {
          return (
            <h4 key={index} className="font-bold text-[#2D5A27] text-[14px] pt-1.5 pb-0.5">
              {renderInlineBold(headingMatch[2])}
            </h4>
          );
        }

        const bulletMatch = line.match(/^[-*•]\s+(.*)$/);
        if (bulletMatch) {
          return (
            <div key={index} className="flex items-start gap-2 pl-1">
              <span className="w-1.5 h-1.5 rounded-full bg-[#2D5A27] mt-2 shrink-0" />
              <div className="flex-1 min-w-0">{renderInlineBold(bulletMatch[1])}</div>
            </div>
          );
        }

        const numberedMatch = line.match(/^(\d+[.)])\s+(.*)$/);
        if (numberedMatch) {
          return (
            <div key={index} className="flex items-start gap-2 pl-1">
              <span className="font-bold text-[#2D5A27] shrink-0">{numberedMatch[1]}</span>
              <div className="flex-1 min-w-0">{renderInlineBold(numberedMatch[2])}</div>
            </div>
          );
        }

        return (
          <p key={index} className="break-words">
            {renderInlineBold(line)}
          </p>
        );
      })}
    </div>
  );
};

const Home: React.FC = () => {
  const { products, categories, appContent, user, loadProducts, loadCategoryData, loading: appLoading } = useAppContext();
  const sortedCategories = useMemo(() => sortCategoriesByOrder(categories), [categories]);
  const { 
    apiKey: effectiveApiKey, 
    requireApiKey, 
    isApiKeyModalOpen, 
    apiKeyModalMessage, 
    openApiKeyModal, 
    closeApiKeyModal 
  } = useAiGuard();
  const { addToCart } = useCart();
  const navigate = useNavigate();

  useEffect(() => {
    const unsubProducts = loadProducts();
    const unsubCategories = loadCategoryData();
    return () => {
      if (unsubProducts) unsubProducts();
      if (unsubCategories) unsubCategories();
    };
  }, []);

  const deviceType = useDeviceType();
  const [selectedBannerIndex, setSelectedBannerIndex] = useState(0);

  const deviceBannersMap = React.useMemo(() => {
    return normalizeDeviceBanners(appContent);
  }, [appContent]);

  const activeDeviceBanners = React.useMemo(() => {
    return getActiveBannersForDevice(deviceBannersMap, deviceType);
  }, [deviceBannersMap, deviceType]);

  const { canAccessFeature, isFeatureEnabled, isAdmin } = useFeatureToggle();
  const canAccessAiCall = canAccessFeature('ai_call');
  const canAccessAiKnowledge = canAccessFeature('ai_product_knowledge');
  const canAccessWeather = canAccessFeature('weather');
  const canAccessMandi = canAccessFeature('mandi');
  const canAccessSchemes = canAccessFeature('schemes');

  const [emblaRef, emblaApi] = useEmblaCarousel(
    { loop: activeDeviceBanners.length > 1 },
    activeDeviceBanners.length > 1 ? [Autoplay({ delay: 4500, stopOnInteraction: false })] : []
  );

  useEffect(() => {
    if (!emblaApi) return;
    const onSelect = () => {
      setSelectedBannerIndex(emblaApi.selectedScrollSnap());
    };
    emblaApi.on('select', onSelect);
    emblaApi.reInit();

    const handleResize = () => {
      emblaApi.reInit();
    };
    window.addEventListener('resize', handleResize);

    return () => {
      emblaApi.off('select', onSelect);
      window.removeEventListener('resize', handleResize);
    };
  }, [emblaApi, activeDeviceBanners]);

  const [emblaVideoRef] = useEmblaCarousel({ align: 'start', containScroll: 'trimSnaps' });
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [mandi, setMandi] = useState<MandiData | null>(null);
  const [aiAdvice, setAiAdvice] = useState<string | null>(null);
  const [isAiLoading, setIsAiLoading] = useState(false);

  // Temporary session-only AI Krishi Sahayak chat state (cleared completely on Close)
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [userQuestion, setUserQuestion] = useState('');
  const [chatMessages, setChatMessages] = useState<KrishiChatMessage[]>([]);
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [chatStatusText, setChatStatusText] = useState('उत्तर तैयार किया जा रहा है...');
  const chatSessionIdRef = useRef<number>(0);
  const chatAbortControllerRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [showDetail, setShowDetail] = useState(false);
  const [zoomImage, setZoomImage] = useState<{ src: string | ImageSource; alt: string } | null>(null);

  const banners = appContent?.banners || BANNERS;

  const videoOverrides = appContent?.videoHubSettings?.overrides || {};
  const [featuredSyncedVideos, setFeaturedSyncedVideos] = useState<YouTubeVideoItem[]>([]);

  useEffect(() => {
    const channelUrl = (appContent?.youtubeChannel?.url || '').trim();
    const channelId = (appContent?.videoHubSettings?.resolvedChannelId || '').trim();
    const channelKey = (channelId || channelUrl).toLowerCase();
    const overridesMap = appContent?.videoHubSettings?.overrides || {};

    const manualKeys = new Set(
      normalizeVideos(appContent?.videos, false).map((v) => v.videoId || v.id)
    );
    const neededOverrideKeys = Object.values(overridesMap)
      .filter(
        (ov) =>
          ov &&
          ov.isFeatured === true &&
          ov.isActive !== false &&
          ov.isDeleted !== true &&
          ov.videoId &&
          !manualKeys.has(ov.videoId)
      )
      .map((ov) => ov.videoId);

    if (neededOverrideKeys.length === 0 || !channelKey) {
      setFeaturedSyncedVideos([]);
      return;
    }

    const cached = getCachedVideoFeed(channelKey, true);
    if (cached && cached.videos.length > 0) {
      const sanitized = sanitizeSyncedVideos(cached.videos);
      setFeaturedSyncedVideos(sanitized);
      const cachedKeys = new Set(sanitized.map((v) => v.videoId || v.id));
      if (neededOverrideKeys.every((k) => cachedKeys.has(k))) {
        return;
      }
    }

    let cancelled = false;
    const params = new URLSearchParams();
    if (channelUrl) params.set('channelUrl', channelUrl);
    if (channelId) params.set('channelId', channelId);

    fetch(withCdnEpoch(`/api/videos/youtube?${params.toString()}`))
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.success && Array.isArray(data.videos)) {
          setFeaturedSyncedVideos(sanitizeSyncedVideos(data.videos));
        }
      })
      .catch(() => {
        // Non-blocking fallback to cached/manual featured videos
      });

    return () => {
      cancelled = true;
    };
  }, [
    appContent?.videos,
    appContent?.youtubeChannel?.url,
    appContent?.videoHubSettings?.resolvedChannelId,
    appContent?.videoHubSettings?.overrides,
  ]);

  const videos = React.useMemo(() => {
    const manualList = normalizeVideos(appContent?.videos, false);
    const seenKeys = new Set<string>();
    const featuredList: YouTubeVideoItem[] = [];

    // 1. Curated manual videos in their saved Display Order (strictly isFeatured === true)
    for (const item of manualList) {
      const key = item.videoId || item.id;
      const ov = key ? videoOverrides[key] : undefined;
      if (ov?.isDeleted === true) continue;

      const isActive = ov?.isActive !== undefined ? ov.isActive : item.isActive;
      const isFeatured = ov?.isFeatured !== undefined ? ov.isFeatured : item.isFeatured;

      if (key) seenKeys.add(key);

      if (isActive !== false && isFeatured === true) {
        featuredList.push({
          ...item,
          title: ov?.title !== undefined ? ov.title : item.title,
          description: ov?.description !== undefined ? ov.description : item.description,
          isShort: ov?.isShort !== undefined ? ov.isShort : item.isShort,
          isPinned: ov?.isPinned !== undefined ? ov.isPinned : item.isPinned,
          displayOrder:
            typeof ov?.displayOrder === 'number' && ov.displayOrder > 0
              ? ov.displayOrder
              : item.displayOrder,
          featuredOrder:
            typeof ov?.featuredOrder === 'number' && ov.featuredOrder > 0
              ? ov.featuredOrder
              : item.featuredOrder,
          isActive: true,
          isFeatured: true,
        });
      }
    }

    // 2. Channel-synced videos explicitly marked Featured ON by Admin
    for (const synced of featuredSyncedVideos) {
      const key = synced.videoId || synced.id;
      if (!key || seenKeys.has(key)) continue;
      const ov = videoOverrides[key];
      if (!ov || ov.isDeleted === true) continue;

      const isActive = ov.isActive !== undefined ? ov.isActive : synced.isActive;
      const isFeatured = ov.isFeatured === true;

      if (isActive !== false && isFeatured) {
        seenKeys.add(key);
        featuredList.push({
          ...synced,
          title: ov.title !== undefined ? ov.title : synced.title,
          description: ov.description !== undefined ? ov.description : synced.description,
          isShort: ov.isShort !== undefined ? ov.isShort : synced.isShort,
          isPinned: ov.isPinned !== undefined ? ov.isPinned : synced.isPinned,
          displayOrder:
            typeof ov.displayOrder === 'number' && ov.displayOrder > 0
              ? ov.displayOrder
              : synced.displayOrder,
          featuredOrder:
            typeof ov.featuredOrder === 'number' && ov.featuredOrder > 0
              ? ov.featuredOrder
              : synced.featuredOrder,
          isActive: true,
          isFeatured: true,
        });
      }
    }

    return sortHomeFeaturedVideos(featuredList);
  }, [appContent?.videos, videoOverrides, featuredSyncedVideos]);
  const partners = (appContent?.partners || PARTNERS.map((name, i) => ({ id: `p${i}`, name, logo: '', isActive: true }))).filter(
    (p) => p.isActive !== false
  );
  const whatsappSection = appContent?.whatsappSection || {
    title: 'WhatsApp पर जुड़ें',
    description: 'सीधे फोटो भेजें और घर बैठे सामान मंगाएं या दुकान पर आकर ले जाएं।',
    mode: 'direct',
    groupLink: ''
  };
  const facebookSection = {
    enabled: appContent?.facebookSection?.enabled !== false,
    title: appContent?.facebookSection?.title || 'Facebook पर जुड़ें',
    description: appContent?.facebookSection?.description || 'हमसे Facebook पर जुड़ें और अपडेट पाएं',
    pageUrl: appContent?.facebookSection?.pageUrl || 'https://www.facebook.com',
    buttonText: appContent?.facebookSection?.buttonText || 'पेज पर जाएं'
  };

  const instagramSection = {
    enabled: appContent?.instagramSection?.enabled !== false,
    title: appContent?.instagramSection?.title || 'Instagram पर जुड़ें',
    description: appContent?.instagramSection?.description || 'हमसे Instagram पर जुड़ें और अपडेट पाएं',
    profileUrl: appContent?.instagramSection?.profileUrl || 'https://www.instagram.com',
    buttonText: appContent?.instagramSection?.buttonText || 'प्रोफाइल देखें'
  };

  const contactInfo = appContent?.contactInfo || {
    whatsapp: '918982338046',
    address: 'डिंपल चौराहा, क्षत्रिय खाती मांगलिक भवन के पास, शामगढ़, जिला मंदसौर, मध्य प्रदेश (458883)',
    timings: 'सुबह 8:00 बजे से रात 8:00 बजे तक (08:00 AM – 08:00 PM)'
  };
  const youtubeChannel = appContent?.youtubeChannel || {
    url: 'https://www.youtube.com/@FalsawdiyaKrishiBazaar',
    label: 'चैनल देखें'
  };

  const featuredProducts = products
    .filter(p => p.isFeatured)
    .sort((a, b) => {
      const orderA = typeof a.featuredOrder === 'number' ? a.featuredOrder : 9999;
      const orderB = typeof b.featuredOrder === 'number' ? b.featuredOrder : 9999;
      if (orderA !== orderB) return orderA - orderB;
      return (a.hindiName || '').localeCompare(b.hindiName || '');
    });

  const currentDate = formatHindiDate(new Date());

  // Logic to get a daily tip based on the month and day
  const getDailyTip = () => {
    const now = new Date();
    const month = now.getMonth();
    const day = now.getDate();
    const tipsForMonth = MONTHLY_TIPS[month] || [];
    
    // Use modulo to cycle through tips if the month has more days than tips (though we have ~30 per month)
    const tipIndex = (day - 1) % tipsForMonth.length;
    return tipsForMonth[tipIndex] || "खेती से जुड़ी जानकारी के लिए ऐप देखते रहें।";
  };

  const dailyTip = getDailyTip();

  useEffect(() => {
    fetchWeather(24.1864, 75.6328).then(setWeather).catch(console.warn);
  }, []);

  useEffect(() => {
    if (!appLoading && effectiveApiKey) {
      fetchMandiBhav('Shamgarh', effectiveApiKey)
        .then(setMandi)
        .catch(err => {
          console.warn("Mandi load failed", err);
        });
    }
  }, [appLoading, effectiveApiKey]);

  useEffect(() => {
    if (isChatOpen) {
      const hasStreaming = chatMessages.some((m) => m.isStreaming);
      messagesEndRef.current?.scrollIntoView({ behavior: hasStreaming ? 'auto' : 'smooth' });
    }
  }, [chatMessages, isChatLoading, isChatOpen]);

  const handleOpenChat = () => {
    if (appLoading) return;

    if (!requireApiKey("AI कृषि चैट का उपयोग करने के लिए कृपया अपनी Gemini API Key जोड़ें।")) {
      return;
    }
    chatAbortControllerRef.current?.abort();
    chatAbortControllerRef.current = null;
    chatSessionIdRef.current += 1;
    setChatMessages([]);
    setUserQuestion('');
    setIsChatLoading(false);
    setChatStatusText('उत्तर तैयार किया जा रहा है...');
    setIsChatOpen(true);
  };

  const handleCloseChat = () => {
    chatAbortControllerRef.current?.abort();
    chatAbortControllerRef.current = null;
    chatSessionIdRef.current += 1;
    setIsChatOpen(false);
    setChatMessages([]);
    setUserQuestion('');
    setIsChatLoading(false);
    setChatStatusText('उत्तर तैयार किया जा रहा है...');
  };

  const handleCancelChatRequest = () => {
    chatAbortControllerRef.current?.abort();
  };

  const handleAskQuestion = async (retryText?: string) => {
    const isRetry = typeof retryText === 'string';
    const question = (isRetry ? retryText : userQuestion).trim();
    if (!question || isChatLoading || appLoading) return;

    if (!requireApiKey("AI से प्रश्न पूछने के लिए कृपया अपनी Gemini API Key जोड़ें।")) {
      return;
    }

    const activeSessionId = chatSessionIdRef.current;

    // Build multi-turn context from valid non-streaming turns only (excluding error placeholders)
    const validTurns: KrishiChatTurn[] = chatMessages
      .filter((m) => !m.isError && !m.isStreaming && m.text.trim().length > 0)
      .map((m) => ({ role: m.role, text: m.text }));

    // When retrying the immediately preceding user question, avoid duplicating it in UI and API history
    const historyForApi =
      isRetry && validTurns.length > 0 && validTurns[validTurns.length - 1].role === 'user'
        ? validTurns.slice(0, -1)
        : validTurns;

    if (isRetry) {
      setChatMessages((prev) => prev.filter((m) => !m.isError && !m.isStreaming));
    } else {
      const userMsg: KrishiChatMessage = {
        id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        role: 'user',
        text: question
      };
      setChatMessages((prev) => [...prev.filter((m) => !m.isError && !m.isStreaming), userMsg]);
      setUserQuestion('');
    }

    chatAbortControllerRef.current?.abort();
    const controller = new AbortController();
    chatAbortControllerRef.current = controller;

    const streamingMsgId = `m_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setChatStatusText('उत्तर तैयार किया जा रहा है...');
    setIsChatLoading(true);

    try {
      const shopProductNames = products
        .map((p) => (p.hindiName || p.name || '').trim())
        .filter(Boolean);

      const catalogItems = products
        .filter((p) => (p.hindiName || p.name || '').trim().length > 0)
        .map((p) => ({
          name: (p.hindiName || p.name || '').trim(),
          brand: (p.brand || '').trim() || undefined,
          description: (p.description || '').replace(/\s+/g, ' ').trim() || undefined,
          crops: Array.isArray(p.crops) ? p.crops : undefined,
          inStock: p.inStock !== false,
          dosage: p.dosage?.show && p.dosage?.value ? p.dosage.value : undefined,
        }));

      const response = await askAiQuestion(
        question,
        weather,
        effectiveApiKey,
        historyForApi,
        { productNames: shopProductNames, catalogItems },
        {
          signal: controller.signal,
          onStatus: (statusMsg) => {
            if (chatSessionIdRef.current === activeSessionId) {
              setChatStatusText(statusMsg);
            }
          },
          onChunk: (partialText) => {
            if (chatSessionIdRef.current !== activeSessionId) return;
            setChatMessages((prev) => {
              const idx = prev.findIndex((m) => m.id === streamingMsgId);
              if (idx >= 0) {
                const updated = [...prev];
                updated[idx] = { ...updated[idx], text: partialText, isStreaming: true };
                return updated;
              }
              return [
                ...prev,
                {
                  id: streamingMsgId,
                  role: 'model',
                  text: partialText,
                  isStreaming: true
                }
              ];
            });
          }
        }
      );
      if (chatSessionIdRef.current !== activeSessionId) return;

      const finalAiMsg: KrishiChatMessage = {
        id: streamingMsgId,
        role: 'model',
        text: response.text,
        verificationStatus: response.verificationStatus,
        sources: response.sources,
        isStreaming: false
      };

      setChatMessages((prev) => {
        const idx = prev.findIndex((m) => m.id === streamingMsgId);
        if (idx >= 0) {
          const updated = [...prev];
          updated[idx] = finalAiMsg;
          return updated;
        }
        return [...prev, finalAiMsg];
      });
    } catch (error: any) {
      if (chatSessionIdRef.current !== activeSessionId) return;

      if (error?.message === 'AI_REQUEST_CANCELLED') {
        setChatMessages((prev) => [
          ...prev.filter((m) => m.id !== streamingMsgId),
          {
            id: `cancel_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            role: 'model',
            text: 'अनुरोध रोक दिया गया है। आप चाहें तो पुनः प्रयास कर सकते हैं।',
            isError: true,
            retryQuestion: question
          }
        ]);
        return;
      }

      console.error("AI Question failed:", error);
      if (error.type === 'key_missing' || error.type === 'key_invalid') {
        openApiKeyModal(error.message);
      }
      const errorMsg: KrishiChatMessage = {
        id: `err_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        role: 'model',
        text: error?.message || "नेटवर्क या सर्वर में समस्या आई। कृपया पुनः प्रयास करें।",
        isError: true,
        retryQuestion: question
      };
      setChatMessages((prev) => [...prev.filter((m) => m.id !== streamingMsgId), errorMsg]);
    } finally {
      if (chatAbortControllerRef.current === controller) {
        chatAbortControllerRef.current = null;
      }
      if (chatSessionIdRef.current === activeSessionId) {
        setIsChatLoading(false);
      }
    }
  };

  const handleGetAiAdvice = async () => {
    if (appLoading) return;

    if (!requireApiKey("AI कृषि सलाह प्राप्त करने के लिए कृपया अपनी Gemini API Key जोड़ें।")) {
      return;
    }

    if (!weather) return;

    setIsAiLoading(true);
    try {
      const advice = await getDynamicAdvice(weather, "Kharif", "Soybean", effectiveApiKey);
      setAiAdvice(advice);
    } catch (error: any) {
      console.error("AI Advice failed:", error);
      if (error.type === 'key_missing' || error.type === 'key_invalid') {
        openApiKeyModal(error.message);
      } else {
        setAiAdvice(error.message || "सलाह उपलब्ध नहीं है।");
      }
    } finally {
      setIsAiLoading(false);
    }
  };

  const handleBuyClick = (product: Product, variant?: { id: string; quantity: string; price: number }) => {
    if (appContent?.hideAllProductPrices || product.hidePrice) return;
    addToCart(product, variant || product.variants?.[0]);
    navigate('/cart');
  };

  return (
    <div className="space-y-6">
      <ApiKeyModal 
        isOpen={isApiKeyModalOpen} 
        onClose={closeApiKeyModal} 
        message={apiKeyModalMessage}
      />
      <div className="flex items-center justify-between px-1">
        <p className="text-xs font-bold text-gray-500 flex items-center gap-1">
          <Calendar className="w-3 h-3" /> {currentDate}
        </p>
        <p className="text-[10px] text-[#2D5A27] font-bold">
          शामगढ़ (Shamgarh)
        </p>
      </div>

      {/* Banner Slider */}
      <div 
        className={cn(
          "w-full overflow-hidden rounded-2xl shadow-lg relative group/slider",
          deviceType === 'mobile' && "aspect-[4/3]",
          deviceType === 'tablet' && "aspect-[16/9]",
          deviceType === 'laptop' && "aspect-[21/9]",
          deviceType === 'desktop' && "aspect-[24/9]"
        )} 
        ref={emblaRef}
      >
        <div className="flex h-full w-full">
          {activeDeviceBanners.map((banner, idx) => {
            const hasLink = Boolean(banner.link);
            const hasImage = Boolean(banner.image);
            const isContain = banner.fitMode === 'contain';

            return (
              <div 
                key={`${banner.id}-${idx}`} 
                onClick={() => {
                  if (banner.link) {
                    if (banner.link.startsWith('http://') || banner.link.startsWith('https://')) {
                      window.open(banner.link, '_blank', 'noopener,noreferrer');
                    } else {
                      navigate(banner.link);
                    }
                  } else if (banner.image) {
                    setZoomImage({ src: banner.image, alt: banner.title || 'Hero Banner' });
                  }
                }}
                className={cn(
                  "relative flex-[0_0_100%] min-w-0 w-full h-full group",
                  hasLink ? "cursor-pointer" : hasImage ? "cursor-zoom-in" : "cursor-default"
                )}
              >
                {banner.image ? (
                  isContain ? (
                    <div className="absolute inset-0 w-full h-full overflow-hidden flex items-center justify-center bg-gray-950">
                      {/* Ambient blur background for safe no-crop fit */}
                      <div 
                        className="absolute inset-0 w-full h-full bg-cover bg-center filter blur-xl opacity-35 scale-110"
                        style={{ backgroundImage: `url(${typeof banner.image === 'string' ? banner.image : (banner.image.fallback || banner.image.primary)})` }}
                      />
                      <SmartImage 
                        src={banner.image} 
                        alt={banner.title || 'Hero Banner'} 
                        className="relative z-10 w-full h-full"
                        objectFit="contain"
                        priority={idx === 0}
                        preferCloudPrimary={true}
                      />
                    </div>
                  ) : (
                    <SmartImage 
                      src={banner.image} 
                      alt={banner.title || 'Hero Banner'} 
                      className="absolute inset-0 w-full h-full"
                      objectFit="cover"
                      priority={idx === 0}
                      preferCloudPrimary={true}
                    />
                  )
                ) : (
                  <div className="absolute inset-0 w-full h-full bg-gradient-to-r from-emerald-900 via-green-800 to-[#1f3d1b] flex items-center justify-center p-6" />
                )}

                {appContent?.showBannerText !== false && (banner.title || banner.subtitle) && (
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent flex flex-col justify-end p-5 sm:p-6 md:p-8 text-white pointer-events-none">
                    {banner.title && (
                      <h2 className="text-lg sm:text-xl md:text-2xl lg:text-3xl font-bold mb-1 drop-shadow-md">
                        {banner.title}
                      </h2>
                    )}
                    {banner.subtitle && (
                      <p className="text-xs sm:text-sm md:text-base opacity-90 drop-shadow-sm font-medium">
                        {banner.subtitle}
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Slide Indicators (Dots) */}
        {activeDeviceBanners.length > 1 && (
          <div className="absolute bottom-3 right-4 z-10 flex items-center gap-1.5 bg-black/40 backdrop-blur-xs px-2.5 py-1 rounded-full pointer-events-auto">
            {activeDeviceBanners.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  emblaApi?.scrollTo(i);
                }}
                className={cn(
                  "h-1.5 rounded-full transition-all duration-300 cursor-pointer",
                  selectedBannerIndex === i ? "w-5 bg-white" : "w-1.5 bg-white/50 hover:bg-white/80"
                )}
                title={`स्लाइड ${i + 1}`}
              />
            ))}
          </div>
        )}

        {/* Next / Previous arrows on Laptop and Desktop */}
        {activeDeviceBanners.length > 1 && (deviceType === 'laptop' || deviceType === 'desktop') && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                emblaApi?.scrollPrev();
              }}
              className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/40 hover:bg-black/70 text-white flex items-center justify-center opacity-0 group-hover/slider:opacity-100 transition-opacity backdrop-blur-xs z-10 cursor-pointer shadow-md"
              title="पिछला बैनर"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                emblaApi?.scrollNext();
              }}
              className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/40 hover:bg-black/70 text-white flex items-center justify-center opacity-0 group-hover/slider:opacity-100 transition-opacity backdrop-blur-xs z-10 cursor-pointer shadow-md"
              title="अगला बैनर"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}
      </div>

      {/* API Key Prompt */}
      {!effectiveApiKey && (
        <motion.div 
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-purple-50 border border-purple-100 rounded-2xl p-4 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3">
            <div className="bg-purple-100 p-2 rounded-xl">
              <Key className="w-5 h-5 text-purple-600" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-purple-900">अपनी API Key सेट करें</h4>
              <p className="text-[10px] text-purple-700">फसल रोग पहचान, AI वॉइस कॉल, ताज़ा मंडी भाव और कृषि सलाह के लिए अपनी Key जोड़ें।</p>
            </div>
          </div>
          <button 
            onClick={() => openApiKeyModal()}
            className="bg-purple-600 text-white text-[10px] font-bold px-3 py-2 rounded-lg whitespace-nowrap active:scale-95 transition-transform cursor-pointer"
          >
            अभी सेट करें
          </button>
        </motion.div>
      )}

      {/* AI Intelligence Cards (Side by side on Tablet & Desktop, full width when single) */}
      {(canAccessAiCall || canAccessAiKnowledge) && (
        <div className={cn(
          "grid gap-3.5 md:gap-4 xl:gap-6 2xl:gap-8 pt-1",
          canAccessAiCall && canAccessAiKnowledge 
            ? "grid-cols-1 md:grid-cols-2" 
            : "grid-cols-1 w-full"
        )}>
          {/* AI Voice Agent Entry Section */}
          {canAccessAiCall && (
            <motion.div 
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
              className="h-full relative"
            >
              <Link to="/ai-call" id="card-ai-agri-call" className="block h-full group focus:outline-none">
                <div className="relative h-full bg-gradient-to-br from-white via-white to-emerald-50/40 rounded-3xl p-5 sm:p-6 border border-gray-200/90 hover:border-emerald-600/40 shadow-xs hover:shadow-md transition-all duration-300 overflow-hidden flex flex-col justify-between cursor-pointer active:scale-[0.99]">
                  {/* Ambient decorative glow */}
                  <div className="absolute -top-12 -right-12 w-36 h-36 bg-gradient-to-br from-emerald-500/10 to-teal-500/0 rounded-full blur-2xl group-hover:scale-125 group-hover:opacity-100 opacity-40 transition-all duration-500 pointer-events-none" />

                  {/* Admin test mode indicator */}
                  {isAdmin && !isFeatureEnabled('ai_call') && (
                    <div className="mb-2.5 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-50/90 border border-amber-200/90 text-amber-900 text-[10.5px] font-bold shadow-2xs">
                      <span className="relative flex h-1.5 w-1.5 shrink-0">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-amber-500"></span>
                      </span>
                      <EyeOff className="w-3 h-3 text-amber-700 shrink-0 stroke-[2.2]" />
                      <span>ग्राहकों के लिए बंद (Hidden)</span>
                    </div>
                  )}

                  <div>
                    {/* Header Row: Clean Icon Pod + Live Status Chip */}
                    <div className="flex items-center justify-between gap-2 mb-3.5 relative z-10">
                      <div className="w-12 h-12 sm:w-13 sm:h-13 rounded-2xl bg-emerald-50 text-[#183D16] border border-emerald-200/80 flex items-center justify-center shadow-2xs group-hover:scale-105 group-hover:bg-[#2D5A27] group-hover:text-white transition-all duration-300">
                        <PhoneCall className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2.2]" />
                      </div>

                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-[#183D16] border border-emerald-200/80 shadow-2xs">
                        <span className="relative flex h-2 w-2">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75"></span>
                          <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-600"></span>
                        </span>
                        <span>लाइव वॉयस कॉल</span>
                      </div>
                    </div>

                    {/* Title & Description */}
                    <div className="relative z-10 space-y-1">
                      <h3 className="text-base sm:text-lg font-black text-gray-900 group-hover:text-[#2D5A27] transition-colors tracking-tight">
                        AI कृषि विशेषज्ञ कॉल
                      </h3>
                      <p className="text-xs sm:text-[13px] text-gray-600 font-medium leading-relaxed">
                        सीधे बोलकर बात करें और फसल समस्या का तुरंत समाधान पाएं
                      </p>
                    </div>
                  </div>

                  {/* Bottom Action Footer */}
                  <div className="mt-4 pt-3.5 border-t border-gray-100 flex items-center justify-between gap-2 relative z-10">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800">
                      <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      इंसानों की तरह बातचीत
                    </span>
                    
                    <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white border border-gray-200 text-gray-800 group-hover:bg-[#2D5A27] group-hover:text-white group-hover:border-[#2D5A27] font-bold text-xs transition-all duration-300 shadow-2xs">
                      <span>कॉल करें</span>
                      <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                    </div>
                  </div>
                </div>
              </Link>
            </motion.div>
          )}

          {/* AI Product Knowledge Entry Section */}
          {canAccessAiKnowledge && (
            <motion.div 
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.05 }}
              className="h-full relative"
            >
              <Link to="/ai-product-knowledge" id="card-ai-product-knowledge" className="block h-full group focus:outline-none">
                <div className="relative h-full bg-gradient-to-br from-white via-white to-amber-50/30 rounded-3xl p-5 sm:p-6 border border-gray-200/90 hover:border-emerald-600/40 shadow-xs hover:shadow-md transition-all duration-300 overflow-hidden flex flex-col justify-between cursor-pointer active:scale-[0.99]">
                  {/* Ambient decorative glow */}
                  <div className="absolute -top-12 -right-12 w-36 h-36 bg-gradient-to-br from-amber-500/10 to-emerald-500/0 rounded-full blur-2xl group-hover:scale-125 group-hover:opacity-100 opacity-40 transition-all duration-500 pointer-events-none" />

                  {/* Admin test mode indicator */}
                  {isAdmin && !isFeatureEnabled('ai_product_knowledge') && (
                    <div className="mb-2.5 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-50/90 border border-amber-200/90 text-amber-900 text-[10.5px] font-bold shadow-2xs">
                      <span className="relative flex h-1.5 w-1.5 shrink-0">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-amber-500"></span>
                      </span>
                      <EyeOff className="w-3 h-3 text-amber-700 shrink-0 stroke-[2.2]" />
                      <span>ग्राहकों के लिए बंद (Hidden)</span>
                    </div>
                  )}

                  <div>
                    {/* Header Row: Clean Icon Pod + Smart Guide Chip */}
                    <div className="flex items-center justify-between gap-2 mb-3.5 relative z-10">
                      <div className="w-12 h-12 sm:w-13 sm:h-13 rounded-2xl bg-amber-50 text-amber-800 border border-amber-200/80 flex items-center justify-center shadow-2xs group-hover:scale-105 group-hover:bg-[#2D5A27] group-hover:text-white transition-all duration-300">
                        <Sprout className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2.2]" />
                      </div>

                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-900 border border-amber-200/80 shadow-2xs">
                        <Sparkles className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span>स्मार्ट डोज़ गाइड</span>
                      </div>
                    </div>

                    {/* Title & Description */}
                    <div className="relative z-10 space-y-1">
                      <h3 className="text-base sm:text-lg font-black text-gray-900 group-hover:text-[#2D5A27] transition-colors tracking-tight">
                        AI उत्पाद जानकारी
                      </h3>
                      <p className="text-xs sm:text-[13px] text-gray-600 font-medium leading-relaxed">
                        दवाई, खाद या टेक्निकल का सही प्रति एकड़ डोज़ और उपयोग विधि जानें
                      </p>
                    </div>
                  </div>

                  {/* Bottom Action Footer */}
                  <div className="mt-4 pt-3.5 border-t border-gray-100 flex items-center justify-between gap-2 relative z-10">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-900">
                      <Sparkles className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      सटीक डोज़ और उपयोग विधि
                    </span>
                    
                    <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white border border-gray-200 text-gray-800 group-hover:bg-[#2D5A27] group-hover:text-white group-hover:border-[#2D5A27] font-bold text-xs transition-all duration-300 shadow-2xs">
                      <span>डोज़ जानें</span>
                      <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                    </div>
                  </div>
                </div>
              </Link>
            </motion.div>
          )}
        </div>
      )}

      {/* Weather, Mandi, & Schemes Dashboard Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3 md:gap-4 xl:gap-6 2xl:gap-8 pt-1">
        <Link to="/weather" className="col-span-1">
          <motion.div 
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            className="bg-gradient-to-br from-[#2D5A27] to-[#3D7A35] rounded-2xl p-4 text-white h-full flex flex-col justify-between shadow-md relative overflow-hidden"
          >
            <div className="relative z-10 flex flex-col justify-between h-full">
              <div className="flex justify-between items-start">
                <CloudSun className="w-8 h-8 text-[#EAB308]" />
                <div className="flex flex-col items-end gap-1">
                  <span className="text-[10px] font-bold opacity-70 uppercase">मौसम</span>
                  {isAdmin && !isFeatureEnabled('weather') && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-black/30 backdrop-blur-xs border border-white/20 text-amber-200 text-[9px] font-bold">
                      <EyeOff className="w-2.5 h-2.5 text-amber-300" />
                      Hidden
                    </span>
                  )}
                </div>
              </div>
              {weather ? (
                <div className="mt-2">
                  <h2 className="text-2xl font-bold leading-none">{weather.temp}°C</h2>
                  <p className="text-[10px] font-medium mt-1 truncate">{translateText(weather.condition)}</p>
                </div>
              ) : (
                <Loader2 className="w-5 h-5 animate-spin opacity-50 my-2" />
              )}
            </div>
          </motion.div>
        </Link>

        <Link to="/mandi" className="col-span-1">
          <motion.div 
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            className="bg-white rounded-2xl p-4 border border-gray-100 h-full flex flex-col justify-between shadow-sm relative group overflow-hidden"
          >
            <div className="relative z-10 flex flex-col justify-between h-full">
              <div className="flex justify-between items-start">
                <TrendingUp className="w-8 h-8 text-[#2D5A27]" />
                <div className="flex flex-col items-end gap-1">
                  <span className="text-[10px] font-bold text-gray-400 uppercase">मंडी भाव</span>
                  {isAdmin && !isFeatureEnabled('mandi') && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900 text-[9px] font-bold">
                      <EyeOff className="w-2.5 h-2.5 text-amber-700" />
                      Hidden
                    </span>
                  )}
                </div>
              </div>
              {mandi ? (
                <div className="animate-in fade-in duration-500 mt-2">
                  <p className="text-[10px] font-bold text-gray-500 truncate">{translateText(mandi.items[0]?.commodity || '')}</p>
                  <h2 className="text-xl font-bold text-[#2D5A27] leading-none">₹{mandi.items[0]?.avgPrice}</h2>
                  <p className="text-[9px] text-gray-400 mt-1 truncate">{translateText(mandi.mandiName)} मंडी</p>
                </div>
              ) : (
                <div className="flex flex-col gap-1 my-2">
                  <div className="h-4 w-12 bg-gray-100 rounded animate-pulse" />
                  <div className="h-6 w-20 bg-gray-100 rounded animate-pulse mt-1" />
                </div>
              )}
            </div>
            <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity z-20">
              <ArrowRight className="w-3 h-3 text-gray-300" />
            </div>
          </motion.div>
        </Link>

        {/* Government Schemes Banner (Takes full width of mobile, 1 column on md+) */}
        <Link to="/schemes" className="col-span-2 md:col-span-1">
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-gradient-to-r from-[#2D5A27] to-[#3D7A35] rounded-2xl p-4 text-white shadow-md flex items-center justify-between overflow-hidden relative h-full"
          >
            <div className="relative z-10">
              <h3 className="text-base sm:text-lg font-bold flex items-center gap-2">
                <Landmark className="w-5 h-5 text-[#EAB308] shrink-0" />
                <span>सरकारी योजनाएं</span>
                {isAdmin && !isFeatureEnabled('schemes') && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-black/30 backdrop-blur-xs border border-white/20 text-amber-200 text-[9px] font-bold">
                    <EyeOff className="w-2.5 h-2.5 text-amber-300" />
                    Hidden
                  </span>
                )}
              </h3>
              <p className="text-xs text-white/80 mt-1">
                PM-Kisan, सब्सिडी और बीमा
              </p>
              <div className="mt-3 inline-flex items-center gap-1 bg-white/20 px-3 py-1 rounded-full text-[10px] font-bold backdrop-blur-sm">
                अभी देखें <ArrowRight className="w-3 h-3" />
              </div>
            </div>
          </motion.div>
        </Link>
      </div>

      {/* Categories */}
      <section className="pt-2">
        <div className="flex items-center justify-between mb-3 px-0.5">
          <div className="flex items-center gap-2">
            <h3 className="text-base sm:text-lg font-extrabold text-[#2A1F18] tracking-tight">
              श्रेणियाँ (Categories)
            </h3>
            <span className="text-[10px] font-extrabold bg-[#2D5A27]/10 text-[#2D5A27] px-2 py-0.5 rounded-full border border-[#2D5A27]/15">
              {sortedCategories.length}
            </span>
          </div>
          <Link 
            to="/products" 
            className="text-xs font-bold text-[#2D5A27] hover:text-[#1E3F1A] flex items-center gap-1 transition-colors"
          >
            <span>सभी उत्पाद</span>
            <ArrowRight className="w-3 h-3" />
          </Link>
        </div>

        <div className="flex flex-wrap justify-center gap-2.5 sm:gap-3.5 xl:gap-4 2xl:gap-5">
          {sortedCategories.map((cat, index) => {
            const nameMatch = (cat.name || '').match(/^(.*?)(?:\s*\((.*?)\))?$/);
            const rawMain = nameMatch && nameMatch[1] ? nameMatch[1].trim() : cat.name;
            const rawSub = nameMatch && nameMatch[2] ? nameMatch[2].trim() : '';
            
            const mainName = rawMain;
            const subName = rawSub;

            return (
              <motion.div
                key={cat.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.03, duration: 0.2 }}
                onClick={() => navigate(`/products?category=${cat.id}`)}
                className="group relative bg-white hover:bg-gradient-to-b hover:from-white hover:to-emerald-50/30 p-2.5 sm:p-3 rounded-2xl sm:rounded-3xl border border-gray-200/80 hover:border-[#2D5A27]/30 shadow-2xs hover:shadow-md transition-all duration-300 flex flex-col items-center text-center justify-between gap-2 cursor-pointer active:scale-95 select-none overflow-hidden w-[calc(33.333%-7px)] sm:w-[calc(25%-11px)] md:w-[calc(16.666%-12px)] lg:w-[calc(12.5%-14px)] 2xl:w-[calc(12.5%-18px)] max-w-[140px]"
              >
                {/* Subtle top hover line indicator */}
                <div className="absolute top-0 left-3 right-3 h-[2px] bg-gradient-to-r from-transparent via-[#2D5A27]/30 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />

                {/* Modern Icon Vessel / Pod */}
                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-b from-[#F7FAF6] to-[#EEF5EC] group-hover:from-[#EAF4E6] group-hover:to-[#DCEBD9] border border-emerald-900/5 group-hover:border-[#2D5A27]/20 flex items-center justify-center p-2 shadow-2xs group-hover:scale-105 transition-all duration-300 shrink-0">
                  {typeof cat.icon === 'string' ? (
                    <span className="text-2xl sm:text-3xl leading-none select-none">{cat.icon}</span>
                  ) : (
                    <SmartImage 
                      src={cat.icon} 
                      alt={cat.name} 
                      className="w-full h-full object-contain filter drop-shadow-2xs" 
                      objectFit="contain" 
                      priority={index < 4} 
                    />
                  )}
                </div>

                {/* Typography with clean Hindi and English hierarchy */}
                <div className="w-full flex flex-col items-center">
                  <span className="font-extrabold text-[11px] sm:text-xs text-[#1E3F1A] group-hover:text-[#2D5A27] transition-colors leading-tight line-clamp-1">
                    {mainName}
                  </span>
                  {subName ? (
                    <span className="text-[9px] sm:text-[10px] font-semibold text-gray-400 group-hover:text-emerald-700/80 transition-colors tracking-tight line-clamp-1 mt-0.5">
                      {subName}
                    </span>
                  ) : (
                    <span className="text-[9px] text-transparent leading-tight select-none">
                      -
                    </span>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* Featured Products */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-lg font-bold text-[#4A3728]">
            विशेष उत्पाद (Featured)
          </h3>
          <Link to="/products" className="text-sm font-bold text-[#2D5A27] flex items-center gap-1">
            सभी देखें <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
        <div className="flex md:flex-wrap justify-start md:justify-center gap-4 xl:gap-5 2xl:gap-6 overflow-x-auto md:overflow-x-visible pb-3 -mx-1 px-1 snap-x">
          {featuredProducts.length === 0 ? (
            <div className="w-full text-center py-8 bg-gray-50 rounded-2xl border-2 border-dashed border-gray-100 flex flex-col items-center gap-2">
              <ShoppingBag className="w-8 h-8 text-gray-200" />
              <p className="text-xs text-gray-400 font-bold">आज के विशेष उत्पाद जल्द ही आएंगे!</p>
            </div>
          ) : (
            featuredProducts.map((product, idx) => (
              <div
                key={`${product.id}-${idx}`}
                className="w-[210px] sm:w-[220px] md:w-[calc(33.333%-11px)] lg:w-[calc(25%-15px)] xl:w-[calc(20%-16px)] 2xl:w-[calc(16.666%-20px)] max-w-[260px] flex-shrink-0 flex flex-col snap-start"
              >
                <FeaturedProductCard
                  product={product}
                  index={idx}
                  onSelect={(p) => {
                    setSelectedProduct(p);
                    setShowDetail(true);
                  }}
                  onZoom={(src, alt) => {
                    setZoomImage({ src, alt });
                  }}
                  onBuy={(p, variant) => {
                    handleBuyClick(p, variant);
                  }}
                />
              </div>
            ))
          )}
        </div>
      </section>

      {/* Popular Brands Showcase Carousel */}
      {partners.length > 0 && (
        <section className="py-3 sm:py-4 overflow-hidden" id="home-popular-brands-section">
          {/* Section Header with Subtle Green Accent */}
          <div className="flex items-center justify-center gap-3 mb-3.5">
            <div className="h-px w-8 sm:w-16 bg-gradient-to-r from-transparent to-emerald-300/80" />
            <div className="inline-flex items-center px-3.5 py-1 bg-white/90 backdrop-blur-xs border border-emerald-100 rounded-full shadow-2xs">
              <span className="text-xs sm:text-[13px] font-black text-gray-800 tracking-wider uppercase">
                Popular Brands
              </span>
            </div>
            <div className="h-px w-8 sm:w-16 bg-gradient-to-l from-transparent to-emerald-300/80" />
          </div>

          {/* Carousel Container with Edge Gradient Fade */}
          <div className="relative flex overflow-x-hidden">
            {/* Subtle Left & Right Edge Gradient Fade Masks for Premium Look */}
            <div className="pointer-events-none absolute left-0 top-0 bottom-0 w-8 sm:w-16 bg-gradient-to-r from-[#FAF8F5] via-[#FAF8F5]/80 to-transparent z-10" />
            <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-8 sm:w-16 bg-gradient-to-l from-[#FAF8F5] via-[#FAF8F5]/80 to-transparent z-10" />

            <motion.div 
              animate={{ x: ["0%", "-50%"] }}
              transition={{ 
                x: {
                  repeat: Infinity,
                  repeatType: "loop",
                  duration: 95,
                  ease: "linear",
                },
              }}
              className="flex gap-3.5 sm:gap-4.5 items-center whitespace-nowrap py-1.5"
            >
              {[...partners, ...partners].map((partner, idx) => (
                <Link
                  key={`${partner.id}-${idx}`}
                  to={`/products?search=${encodeURIComponent(partner.name)}`}
                  title={`${partner.name} के उत्पाद देखें`}
                  className="group relative flex flex-col justify-between w-[126px] sm:w-[142px] h-[88px] sm:h-[96px] p-2 sm:p-2.5 bg-white rounded-2xl border border-gray-200/80 shadow-2xs hover:shadow-md hover:border-emerald-300 hover:-translate-y-1 active:scale-95 transition-all duration-300 cursor-pointer shrink-0 select-none"
                >
                  {/* Logo Area (Proper Aspect Ratio, Perfectly Centered, 100% Uncropped) */}
                  <div className="w-full h-11 sm:h-12 flex items-center justify-center px-1 py-0.5">
                    {partner.logo ? (
                      <SmartImage 
                        src={partner.logo} 
                        alt={partner.name} 
                        className="w-full h-full"
                        objectFit="contain"
                      />
                    ) : (
                      <span className="text-[11px] font-black text-[#2D5A27] tracking-tight">{partner.name}</span>
                    )}
                  </div>

                  {/* Company Name Under Logo */}
                  <div className="w-full pt-1 border-t border-gray-100 flex items-center justify-center">
                    <span className="text-[10px] sm:text-[11px] font-bold text-gray-600 group-hover:text-[#2D5A27] transition-colors truncate max-w-[110px] text-center leading-tight">
                      {partner.name}
                    </span>
                  </div>
                </Link>
              ))}
            </motion.div>
          </div>
        </section>
      )}

      {/* YouTube Videos Section */}
      {videos.length > 0 && (
        <section className="space-y-3" id="home-youtube-videos-section">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-[#4A3728] flex items-center gap-2">
              <Youtube className="w-6 h-6 text-red-600" />
              खेती की वीडियो (Videos)
            </h3>
            <a 
              href={youtubeChannel.url} 
              target="_blank" 
              rel="noopener noreferrer"
              className="text-xs font-bold text-red-600 flex items-center gap-1 hover:underline transition-colors"
            >
              {youtubeChannel.label} <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          
          <div className="overflow-hidden -mx-4 px-4" ref={emblaVideoRef}>
            <div className={cn("flex gap-4", videos.length <= 3 && "md:justify-center")}>
              {videos.map((video, idx) => {
                const targetVideoId =
                  video.videoId ||
                  extractYouTubeVideoId(video.videoUrl || '') ||
                  video.id;
                const inAppVideoPath = targetVideoId
                  ? `/videos?v=${encodeURIComponent(targetVideoId)}`
                  : '/videos';

                return (
                  <div key={`${video.id}-${idx}`} className="flex-[0_0_85%] sm:flex-[0_0_45%] md:flex-[0_0_31%] lg:flex-[0_0_23%] min-w-0">
                    <Link 
                      to={inAppVideoPath}
                      className="block bg-white rounded-2xl overflow-hidden shadow-sm border border-gray-100 active:scale-95 transition-transform group"
                    >
                      <div className="aspect-video relative bg-gray-900">
                        <SmartImage 
                          src={resolveVideoThumbnail(video)} 
                          alt={video.title} 
                          className="absolute inset-0 w-full h-full"
                          objectFit="cover"
                        />
                        <div className="absolute inset-0 bg-black/15 flex items-center justify-center group-hover:bg-black/25 transition-colors">
                          <div className="bg-red-600 text-white w-14 h-10 rounded-[14px] flex items-center justify-center shadow-xl group-hover:scale-105 transition-transform">
                            <Play className="w-6 h-6 fill-white text-white ml-1" />
                          </div>
                        </div>
                      </div>
                      <div className="p-3">
                        <h4 className="text-sm font-bold text-gray-800 line-clamp-2">
                          {translateText(video.title)}
                        </h4>
                        {video.description && (
                          <p className="text-xs text-gray-500 line-clamp-1 mt-1">
                            {translateText(video.description)}
                          </p>
                        )}
                      </div>
                    </Link>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* WhatsApp, Social Media & Address Section - Horizontally Centered Responsive Cards */}
      <div className="flex flex-wrap justify-center gap-3.5 md:gap-4 xl:gap-6 2xl:gap-8">
        {/* Modern WhatsApp Card */}
        <div 
          onClick={() => {
            if (whatsappSection.mode === 'group' && whatsappSection.groupLink) {
              window.open(whatsappSection.groupLink, '_blank');
            } else {
              const message = encodeURIComponent("नमस्ते फल्सावदिया कृषि बाजार, मुझे खेती के बारे में जानकारी चाहिए।");
              window.open(`https://wa.me/${contactInfo.whatsapp}?text=${message}`, '_blank');
            }
          }}
          className="w-full md:w-[calc(50%-8px)] lg:w-[calc(33.333%-11px)] xl:w-[calc(33.333%-16px)] 2xl:w-[calc(33.333%-22px)] max-w-xl lg:max-w-none bg-gradient-to-br from-emerald-50/70 via-white to-emerald-50/30 border border-emerald-200/80 hover:border-emerald-400 rounded-3xl p-4 sm:p-5 shadow-xs hover:shadow-md transition-all flex flex-col justify-between gap-3 text-left cursor-pointer active:scale-[0.99] group relative overflow-hidden"
        >
          {/* Subtle Ambient Glow */}
          <div className="absolute -right-8 -bottom-8 w-28 h-28 bg-[#25D366]/10 rounded-full blur-2xl pointer-events-none group-hover:bg-[#25D366]/20 transition-colors" />

          {/* Top Header */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-gradient-to-br from-[#25D366] to-[#1ebe57] text-white flex items-center justify-center shadow-md shadow-[#25D366]/25 group-hover:scale-105 transition-transform shrink-0">
                <MessageCircle className="w-6 h-6 fill-white" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#25D366] animate-pulse shrink-0" />
                  <span className="text-[10px] font-bold text-[#128C7E] uppercase tracking-wider">
                    {whatsappSection.mode === 'group' 
                      ? 'कृषि समुदाय ग्रुप' 
                      : 'सीधी सहायता'}
                  </span>
                </div>
                <h4 className="font-extrabold text-sm sm:text-base text-gray-900 group-hover:text-[#128C7E] transition-colors truncate">
                  {translateText(whatsappSection.title)}
                </h4>
              </div>
            </div>
            <span className="bg-emerald-100/90 text-[#128C7E] border border-emerald-200 text-[10px] font-black px-2.5 py-1 rounded-full uppercase tracking-wider shrink-0">
              WhatsApp
            </span>
          </div>

          {/* Description */}
          <p className="text-xs text-gray-600 font-medium leading-relaxed line-clamp-2">
            {translateText(whatsappSection.description)}
          </p>

          {/* Action Row */}
          <div className="pt-2 border-t border-emerald-100/80 flex items-center justify-between mt-auto text-xs font-bold text-[#128C7E]">
            <span className="flex items-center gap-1.5 group-hover:gap-2 transition-all">
              {whatsappSection.mode === 'group' 
                ? 'ग्रुप में शामिल हों' 
                : 'मैसेज करें'}
            </span>
            <span className="w-7 h-7 rounded-xl bg-[#25D366] group-hover:bg-[#20ba59] text-white flex items-center justify-center shadow-xs group-hover:translate-x-0.5 transition-all">
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </div>

        {/* Social Media Cards (Side by Side) */}
        {(facebookSection.enabled || instagramSection.enabled) && (
          <div className={cn(
            "w-full md:w-[calc(50%-8px)] lg:w-[calc(33.333%-11px)] xl:w-[calc(33.333%-16px)] 2xl:w-[calc(33.333%-22px)] max-w-xl lg:max-w-none flex flex-col justify-between gap-3",
            facebookSection.enabled && instagramSection.enabled ? "grid grid-cols-2" : "flex flex-col"
          )}>
            {/* Modern Facebook Card */}
            {facebookSection.enabled && (
              <div 
                onClick={() => {
                  const url = facebookSection.pageUrl.trim() || 'https://www.facebook.com';
                  window.open(url.startsWith('http') ? url : `https://${url}`, '_blank');
                }}
                className="h-full bg-gradient-to-br from-blue-50/70 via-white to-blue-50/30 border border-blue-200/80 hover:border-blue-400 rounded-3xl p-3.5 sm:p-4 flex flex-col justify-between gap-3 active:scale-[0.99] transition-all text-left cursor-pointer shadow-xs hover:shadow-md group relative overflow-hidden"
              >
                <div className="flex items-center justify-between w-full">
                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-gradient-to-br from-[#1877F2] to-[#0D65D9] text-white flex items-center justify-center shadow-md shadow-blue-500/20 group-hover:scale-105 transition-transform shrink-0">
                    <Facebook className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                  </div>
                  <span className="text-[10px] font-bold text-blue-600 bg-blue-100/70 px-2 py-0.5 rounded-full border border-blue-200/60">
                    Facebook
                  </span>
                </div>

                <div>
                  <h4 className="font-extrabold text-xs sm:text-sm text-gray-900 group-hover:text-[#1877F2] transition-colors truncate">
                    {translateText(facebookSection.title)}
                  </h4>
                  <p className="text-[10px] sm:text-xs text-gray-500 font-medium line-clamp-1 mt-0.5">
                    {translateText(facebookSection.description)}
                  </p>
                </div>

                <div className="pt-2 border-t border-blue-100/80 flex items-center justify-between text-[10px] sm:text-xs font-extrabold text-[#1877F2]">
                  <span className="truncate">{translateText(facebookSection.buttonText || 'प्रोफाइल देखें')}</span>
                  <span className="w-6 h-6 rounded-lg bg-blue-50 group-hover:bg-[#1877F2] group-hover:text-white text-[#1877F2] flex items-center justify-center transition-colors">
                    <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                  </span>
                </div>
              </div>
            )}

            {/* Modern Instagram Card */}
            {instagramSection.enabled && (
              <div 
                onClick={() => {
                  const url = instagramSection.profileUrl.trim() || 'https://www.instagram.com';
                  window.open(url.startsWith('http') ? url : `https://${url}`, '_blank');
                }}
                className="h-full bg-gradient-to-br from-pink-50/70 via-white to-purple-50/30 border border-pink-200/80 hover:border-pink-400 rounded-3xl p-3.5 sm:p-4 flex flex-col justify-between gap-3 active:scale-[0.99] transition-all text-left cursor-pointer shadow-xs hover:shadow-md group relative overflow-hidden"
              >
                <div className="flex items-center justify-between w-full">
                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF] text-white flex items-center justify-center shadow-md shadow-pink-500/20 group-hover:scale-105 transition-transform shrink-0">
                    <Instagram className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                  </div>
                  <span className="text-[10px] font-bold text-pink-600 bg-pink-100/70 px-2 py-0.5 rounded-full border border-pink-200/60">
                    Instagram
                  </span>
                </div>

                <div>
                  <h4 className="font-extrabold text-xs sm:text-sm text-gray-900 group-hover:text-[#DD2A7B] transition-colors truncate">
                    {translateText(instagramSection.title) || 'इंस्टाग्राम पर हमें फॉलो करें'}
                  </h4>
                  <p className="text-[10px] sm:text-xs text-gray-500 font-medium line-clamp-1 mt-0.5">
                    {translateText(instagramSection.description) || 'आधुनिक खेती के वीडियो और रील्स देखें'}
                  </p>
                </div>

                <div className="pt-2 border-t border-pink-100/80 flex items-center justify-between text-[10px] sm:text-xs font-extrabold text-[#DD2A7B]">
                  <span className="truncate">{translateText(instagramSection.buttonText) || 'अभी फॉलो करें'}</span>
                  <span className="w-6 h-6 rounded-lg bg-pink-50 group-hover:bg-[#DD2A7B] group-hover:text-white text-[#DD2A7B] flex items-center justify-center transition-colors">
                    <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Modern Address & Store Card */}
        <div 
          onClick={() => {
            const mapQuery = encodeURIComponent("डिंपल चौराहा क्षत्रिय खाती मांगलिक भवन शामगढ़ मंदसौर 458883");
            window.open(`https://www.google.com/maps/search/?api=1&query=${mapQuery}`, '_blank');
          }}
          className="w-full md:w-[calc(50%-8px)] lg:w-[calc(33.333%-11px)] xl:w-[calc(33.333%-16px)] 2xl:w-[calc(33.333%-22px)] max-w-xl lg:max-w-none bg-gradient-to-br from-emerald-50/70 via-white to-emerald-50/30 border border-emerald-200/80 hover:border-emerald-400 rounded-3xl p-4 sm:p-5 flex flex-col justify-between gap-3.5 active:scale-[0.99] transition-all text-left cursor-pointer shadow-xs hover:shadow-md group relative overflow-hidden"
        >
          {/* Subtle Ambient Glow */}
          <div className="absolute -right-8 -bottom-8 w-28 h-28 bg-[#25D366]/10 rounded-full blur-2xl pointer-events-none group-hover:bg-[#25D366]/20 transition-colors" />

          {/* Header Row */}
          <div className="flex items-center justify-between w-full">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-gradient-to-br from-[#25D366] to-[#1ebe57] text-white flex items-center justify-center shadow-md shadow-[#25D366]/25 group-hover:scale-105 transition-transform shrink-0">
                <MapPin className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#128C7E] block">
                  हमारा स्थायी पता
                </span>
                <h4 className="font-extrabold text-xs sm:text-sm text-gray-900 group-hover:text-[#128C7E] transition-colors leading-snug">
                  फल्सावदिया कृषि बाजार
                </h4>
              </div>
            </div>
            <span className="text-[10px] font-bold text-[#128C7E] bg-emerald-100/90 px-2.5 py-0.5 rounded-full border border-emerald-200 shrink-0">
              शामगढ़
            </span>
          </div>

          {/* Address Content & Timings */}
          <div className="space-y-2">
            <p className="text-xs sm:text-[13px] font-medium text-gray-700 leading-relaxed">
              {contactInfo.address || 'डिंपल चौराहा, क्षत्रिय खाती मांगलिक भवन के पास, शामगढ़, जिला मंदसौर, मध्य प्रदेश (458883)'}
            </p>

            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/90 border border-emerald-100/80 text-[11px] font-semibold text-gray-600 shadow-2xs">
              <Clock className="w-3.5 h-3.5 text-[#128C7E] shrink-0" />
              <span>
                दुकान समय: <strong className="text-gray-900 font-bold">सुबह 8:00 से रात 8:00 बजे तक</strong>
              </span>
            </div>
          </div>

          {/* Modern Action Footer (matching WhatsApp card) */}
          <div className="pt-2.5 border-t border-emerald-100/80 flex items-center justify-between text-xs font-extrabold text-[#128C7E]">
            <span className="flex items-center gap-1.5">
              <ExternalLink className="w-3.5 h-3.5" />
              <span>गूगल मैप पर लोकेशन देखें</span>
            </span>
            <span className="w-7 h-7 rounded-xl bg-[#25D366] group-hover:bg-[#20ba59] text-white flex items-center justify-center shadow-xs group-hover:translate-x-0.5 transition-all">
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </div>
      </div>

      {/* AI Krishi Sahayak & Daily Farming Tip Card */}
      <section className="relative bg-gradient-to-br from-emerald-50/60 via-white to-green-50/40 rounded-3xl border border-emerald-200/80 shadow-[0_10px_30px_-12px_rgba(34,197,94,0.16)] overflow-hidden">
        {/* Subtle Ambient Light Accent */}
        <div className="pointer-events-none absolute -top-16 -right-16 w-48 h-48 rounded-full bg-emerald-400/12 blur-3xl" />

        {/* Main Interactive Zone */}
        <div className="relative p-4 sm:p-6 2xl:p-7 flex flex-col md:flex-row md:items-center md:justify-between gap-4 sm:gap-6">
          {/* Identity & Heading */}
          <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-emerald-400 to-green-500 text-white flex items-center justify-center shadow-md shadow-emerald-400/25 ring-4 ring-emerald-100 shrink-0">
              <MessageCircle className="w-6 h-6 text-white" />
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-gray-900 text-lg sm:text-xl leading-tight tracking-tight">
                AI कृषि सहायक
              </h3>
              <p className="text-xs sm:text-sm text-gray-600 font-medium mt-1 leading-snug">
                अपनी खेती से जुड़ा कोई भी सवाल पूछें।
              </p>
            </div>
          </div>

          {/* Primary Action Zone - Modern Interactive Ask Bar Button */}
          <div className="w-full md:w-auto md:min-w-[330px] lg:min-w-[360px] shrink-0">
            <button
              type="button"
              onClick={handleOpenChat}
              disabled={isAiLoading}
              className="group w-full min-h-[52px] flex items-center justify-between gap-2.5 bg-gradient-to-r from-emerald-50/80 via-white to-green-50/80 hover:from-emerald-100/70 hover:to-green-100/70 active:scale-[0.985] border-[1.5px] border-emerald-300 hover:border-emerald-500 p-1.5 pl-2 rounded-2xl shadow-[0_8px_22px_-8px_rgba(34,197,94,0.2)] hover:shadow-[0_12px_26px_-8px_rgba(34,197,94,0.3)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 transition-all duration-200 disabled:opacity-50 cursor-pointer"
              title="खेती से जुड़ा सवाल पूछें और AI कृषि सहायक से बात करें"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-emerald-100/80 border border-emerald-200 flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105">
                  {isAiLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                  ) : (
                    <Wheat className="w-[18px] h-[18px] text-emerald-600" />
                  )}
                </span>
                <span className="text-[13.5px] sm:text-[15px] font-extrabold text-emerald-700 tracking-tight truncate">
                  AI कृषि सहायक से सवाल पूछें
                </span>
              </span>
              <span className="w-10 h-9 rounded-xl bg-gradient-to-br from-emerald-400 to-green-500 group-hover:from-emerald-500 group-hover:to-green-600 text-white shadow-sm shadow-emerald-400/30 flex items-center justify-center shrink-0 transition-all duration-200">
                <Send className="w-4 h-4 text-white group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform duration-200" />
              </span>
            </button>
          </div>
        </div>

        {/* Hairline-Separated Daily Tip Footer Band */}
        <div className="bg-emerald-50/70 border-t border-emerald-200/70 px-4 sm:px-6 2xl:px-7 py-3 sm:py-3.5 flex items-center gap-3">
          <span className="w-8 h-8 rounded-xl bg-white border border-emerald-200/80 shadow-2xs flex items-center justify-center shrink-0">
            <Sprout className="w-4 h-4 text-emerald-600" />
          </span>
          <p className="text-xs sm:text-[13px] leading-relaxed text-gray-700 font-medium">
            <span className="font-bold text-emerald-700">आज की सलाह: </span>
            {aiAdvice || translateText(dailyTip)}
          </p>
        </div>
      </section>

      {/* AI Chat Modal */}
      <AnimatePresence>
        {isChatOpen && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 z-[250] backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[95%] max-w-md bg-white rounded-3xl shadow-2xl z-[251] overflow-hidden flex flex-col max-h-[82vh]"
            >
              <div className="bg-[#2D5A27] p-5 text-white flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="bg-white/20 p-2 rounded-xl">
                    <Sparkles className="w-5 h-5 text-[#EAB308]" />
                  </div>
                  <div>
                    <h3 className="font-bold">AI कृषि सहायक</h3>
                    <p className="text-[10px] opacity-80">अस्थायी संदर्भ-सक्षम चैट (बंद करते ही रीसेट)</p>
                  </div>
                </div>
                <button 
                  type="button"
                  onClick={handleCloseChat}
                  className="p-2 hover:bg-white/10 rounded-full transition-colors cursor-pointer"
                  title="चैट बंद करें और अस्थायी बातचीत साफ़ करें"
                >
                  <CloseIcon className="w-5 h-5" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto flex-1 space-y-4">
                {chatMessages.length === 0 && !isChatLoading && (
                  <div className="text-center py-10 space-y-1.5">
                    <p className="text-sm text-gray-500 font-medium">
                      आप अपना कृषि प्रश्न नीचे लिख सकते हैं।
                    </p>
                    <p className="text-[11px] text-gray-400">
                      एक ही चैट में लगातार फॉलो-अप सवाल पूछें — बंद करने पर इतिहास अपने-आप हट जाएगा।
                    </p>
                  </div>
                )}

                {chatMessages.map((msg) =>
                  msg.role === 'user' ? (
                    <div key={msg.id} className="flex justify-end">
                      <div className="bg-[#2D5A27] text-white p-3 rounded-2xl rounded-tr-none text-sm max-w-[85%] shadow-sm font-medium break-words">
                        {msg.text}
                      </div>
                    </div>
                  ) : msg.isError ? (
                    <div
                      key={msg.id}
                      className="bg-rose-50 border border-rose-200 p-3.5 rounded-2xl rounded-tl-none text-xs text-rose-800 space-y-2 shadow-xs"
                    >
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        <p className="font-medium leading-relaxed">{msg.text}</p>
                      </div>
                      {msg.retryQuestion && (
                        <button
                          type="button"
                          disabled={isChatLoading}
                          onClick={() => handleAskQuestion(msg.retryQuestion)}
                          className="inline-flex items-center gap-1.5 bg-white border border-rose-200 hover:bg-rose-100 text-rose-700 font-bold px-3 py-1.5 rounded-xl text-[11px] transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>पुनः प्रयास करें</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    <motion.div
                      key={msg.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="bg-[#F5F2ED] p-4 rounded-2xl rounded-tl-none shadow-sm border border-[#E8E2D8] space-y-3"
                    >
                      <FormattedAiChatText text={msg.text} />

                      {msg.isStreaming && (
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E2DCD0] text-[11px] text-[#2D5A27] font-semibold">
                          <span className="flex items-center gap-1.5">
                            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                            <span>{chatStatusText || 'उत्तर तैयार हो रहा है...'}</span>
                          </span>
                          <button
                            type="button"
                            onClick={handleCancelChatRequest}
                            className="text-[10px] font-bold text-rose-700 hover:text-rose-800 px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200 cursor-pointer"
                          >
                            रोकें
                          </button>
                        </div>
                      )}

                      {/* Verified / Partial / Unverified / General Status & Grounding Sources */}
                      {!msg.isStreaming && msg.verificationStatus === 'verified' && (
                        <div className="pt-2.5 border-t border-[#E2DCD0] space-y-2">
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold">
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>विश्वसनीय व आधिकारिक स्रोतों से सत्यापित</span>
                          </div>

                          {msg.sources && msg.sources.length > 0 && (
                            <div className="space-y-1.5">
                              <p className="text-[10px] font-bold text-[#5C4938] uppercase tracking-wider flex items-center gap-1">
                                <BookOpen className="w-3 h-3 text-[#2D5A27]" />
                                <span>संदर्भ स्रोत (Sources)</span>
                              </p>
                              <div className="flex flex-wrap gap-1.5">
                                {msg.sources.map((src, sIdx) => (
                                  <a
                                    key={`${src.uri}_${sIdx}`}
                                    href={src.uri}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white hover:bg-emerald-50 border border-[#DED6C8] text-[10px] font-semibold text-[#2D5A27] transition-colors max-w-full"
                                  >
                                    <span className="truncate max-w-[190px]">{src.title}</span>
                                    {src.trustLevel === 'govt_official' && (
                                      <span className="px-1 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9px] font-bold shrink-0">
                                        सरकारी
                                      </span>
                                    )}
                                    <ExternalLink className="w-2.5 h-2.5 shrink-0 opacity-75" />
                                  </a>
                                ))}
                              </div>
                            </div>
                          )}

                          <p className="text-[10.5px] leading-relaxed text-[#5C4938]/90 bg-[#F7F3EA] border border-[#E5DEC9] rounded-xl px-2.5 py-1.5">
                            सावधानी सूचना: यह जानकारी डिजिटल स्रोतों पर आधारित है। दवा, खाद या मिश्रण के उपयोग से पहले प्रोडक्ट लेबल और फल्सावदिया कृषि बाजार (डिंपल चौराहा, शामगढ़) पर सही मात्रा व उपयोग की पुष्टि ज़रूर कर लें।
                          </p>
                        </div>
                      )}

                      {!msg.isStreaming && msg.verificationStatus === 'general' && (
                        <div className="pt-2.5 border-t border-[#E2DCD0]">
                          <p className="text-[10.5px] leading-relaxed text-[#5C4938]/90 bg-[#F7F3EA] border border-[#E5DEC9] rounded-xl px-2.5 py-1.5">
                            सामान्य कृषि सूचना (आधिकारिक लाइव सत्यापन नहीं): किसी भी दवा, खाद या मिश्रण के उपयोग से पहले प्रोडक्ट लेबल अथवा फल्सावदिया कृषि बाजार (डिंपल चौराहा, शामगढ़) पर पुष्टि ज़रूर कर लें।
                          </p>
                        </div>
                      )}

                      {!msg.isStreaming && (msg.verificationStatus === 'unverified' || msg.verificationStatus === 'partial') && (
                        <div className="pt-2.5 border-t border-[#E2DCD0] space-y-2">
                          <div className="bg-amber-50 border border-amber-200/90 rounded-xl p-2.5 text-[11px] text-amber-900 space-y-1">
                            <div className="flex items-center gap-1.5 font-bold text-amber-800">
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                              <span>
                                {msg.verificationStatus === 'partial'
                                  ? 'आंशिक सत्यापन सूचना (कृपया लेबल व दुकान से पुष्टि करें)'
                                  : 'सत्यापन सूचना (ऑनलाइन आधिकारिक सत्यापन उपलब्ध नहीं)'}
                              </span>
                            </div>
                            <p className="text-[10.5px] leading-relaxed text-amber-900/90">
                              {msg.verificationStatus === 'partial'
                                ? 'यह जानकारी सामान्य वेब स्रोतों पर आधारित है, सरकारी या कंपनी के आधिकारिक दस्तावेज़ से पूर्ण सत्यापन नहीं हुआ है। कृपया उपयोग या किसी मिश्रण से पहले प्रोडक्ट लेबल और फल्सावदिया कृषि बाजार (डिंपल चौराहा, शामगढ़) पर आकर सही जानकारी की पुष्टि ज़रूर कर लें।'
                                : 'यह जानकारी अभी लाइव आधिकारिक स्रोतों से पूरी तरह सत्यापित नहीं हो पाई है। कृपया दवा, बीज या खाद के उपयोग अथवा किसी भी मिश्रण से पहले प्रोडक्ट लेबल तथा फल्सावदिया कृषि बाजार (डिंपल चौराहा, शामगढ़) पर आकर सही जानकारी की पुष्टि और सत्यापन ज़रूर कर लें।'}
                            </p>
                          </div>

                          {msg.sources && msg.sources.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {msg.sources.map((src, sIdx) => (
                                <a
                                  key={`${src.uri}_${sIdx}`}
                                  href={src.uri}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white hover:bg-amber-50 border border-[#DED6C8] text-[10px] font-medium text-[#5C4938] transition-colors max-w-full"
                                >
                                  <span className="truncate max-w-[180px]">{src.title}</span>
                                  <ExternalLink className="w-2.5 h-2.5 shrink-0 opacity-70" />
                                </a>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </motion.div>
                  )
                )}

                {isChatLoading && !chatMessages.some((m) => m.isStreaming) && (
                  <div className="flex items-center justify-between gap-2 text-[#2D5A27] font-bold text-xs bg-[#2D5A27]/5 border border-[#2D5A27]/15 p-3 rounded-xl">
                    <span className="flex items-center gap-2 min-w-0">
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                      <span className="leading-snug">{chatStatusText}</span>
                    </span>
                    <button
                      type="button"
                      onClick={handleCancelChatRequest}
                      className="shrink-0 text-[11px] font-bold text-rose-700 hover:text-rose-800 px-2.5 py-1 rounded-lg bg-white border border-rose-200 cursor-pointer"
                    >
                      रोकें
                    </button>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              <div className="p-5 bg-gray-50 border-t border-gray-100">
                <div className="flex gap-2">
                  <div className="flex-1 relative">
                    <input 
                      type="text" 
                      value={userQuestion}
                      onChange={(e) => setUserQuestion(e.target.value)}
                      placeholder="यहाँ अपना प्रश्न लिखें..."
                      className="w-full bg-white border border-gray-200 rounded-2xl py-3 px-4 text-sm focus:outline-none focus:ring-2 focus:ring-[#2D5A27]"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          handleAskQuestion();
                        }
                      }}
                    />
                  </div>
                  <button 
                    type="button"
                    onClick={() => handleAskQuestion()}
                    disabled={isChatLoading || !userQuestion.trim()}
                    className="bg-[#2D5A27] text-white p-3 rounded-2xl shadow-lg active:scale-95 transition-transform disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="w-5 h-5" />
                  </button>
                </div>
                <p className="text-[9px] text-gray-400 text-center mt-3">
                  AI द्वारा दी गई सलाह सामान्य जानकारी के लिए है।
                </p>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <ProductDetailModal
        isOpen={showDetail}
        onClose={() => setShowDetail(false)}
        product={selectedProduct}
        onBuy={handleBuyClick}
      />

      <ImageZoomModal
        isOpen={!!zoomImage}
        onClose={() => setZoomImage(null)}
        imageSrc={zoomImage?.src || ''}
        altText={zoomImage?.alt || ''}
      />
    </div>
  );
};

export default Home;
