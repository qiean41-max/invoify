"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";

// ShadCn
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

// Icons
import { Mic, MicOff, X, Check, Loader2, AlertCircle, Volume2, VolumeX, RefreshCw, History, Keyboard, Sparkles, Trash2, Edit3, Play, Pause } from "lucide-react";

// Contexts
import { useTranslationContext } from "@/contexts/TranslationContext";

// Types
import { ItemType } from "@/types";

// Voice recognition types
type SpeechRecognitionEvent = {
    results: SpeechRecognitionResultList;
    resultIndex: number;
};

type SpeechRecognitionResultList = {
    length: number;
    [index: number]: SpeechRecognitionResult;
};

type SpeechRecognitionResult = {
    length: number;
    [index: number]: SpeechRecognitionAlternative;
    isFinal: boolean;
};

type SpeechRecognitionAlternative = {
    transcript: string;
    confidence: number;
};

declare global {
    interface Window {
        SpeechRecognition: any;
        webkitSpeechRecognition: any;
        SpeechSynthesis: any;
        speechSynthesis: SpeechSynthesis;
    }
}

// Parsed item from voice
type ParsedVoiceItem = {
    name: string;
    quantity: number;
    unitPrice: number;
    description?: string;
};

type VoiceHistoryItem = {
    id: string;
    text: string;
    timestamp: number;
    items: ParsedVoiceItem[];
};

type VoiceInputProps = {
    onItemsParsed: (items: ParsedVoiceItem[]) => void;
};

// Chinese number mapping
const chineseNumbers: Record<string, number> = {
    '零': 0, '〇': 0,
    '一': 1, '二': 2, '三': 3, '四': 4, '五': 5,
    '六': 6, '七': 7, '八': 8, '九': 9,
    '十': 10, '百': 100, '千': 1000, '万': 10000,
    '壹': 1, '贰': 2, '叁': 3, '肆': 4, '伍': 5,
    '陆': 6, '柒': 7, '捌': 8, '玖': 9,
    '拾': 10, '佰': 100, '仟': 1000,
};

// Parse Chinese number to Arabic number
const parseChineseNumber = (text: string): number => {
    if (!text) return 0;
    
    const digitMatch = text.match(/\d+(\.\d+)?/);
    if (digitMatch) {
        return parseFloat(digitMatch[0]);
    }
    
    let result = 0;
    let temp = 0;
    let unit = 1;
    
    const chars = text.split('');
    for (let i = 0; i < chars.length; i++) {
        const char = chars[i];
        const num = chineseNumbers[char];
        
        if (num === undefined) continue;
        
        if (num >= 10) {
            if (temp === 0) temp = 1;
            result += temp * num;
            temp = 0;
            unit = num;
        } else {
            temp = num;
        }
    }
    
    result += temp;
    return result || 0;
};

// Enhanced parse voice text to items with more patterns
const parseVoiceText = (text: string): ParsedVoiceItem[] => {
    if (!text.trim()) return [];
    
    const items: ParsedVoiceItem[] = [];
    
    // Enhanced item separators
    const itemSeparators = [
        /[,，。；;]/,
        /(?:另外|还有|接下来|然后|下一个|再添加|再加|以及|和)/,
        /(?:\s+)(?=苹果|香蕉|笔记本|电脑|手机|鼠标|键盘|显示器|打印机|文具|纸张|笔|杯子|文件夹|订书机)/,
    ];
    
    const parts: string[] = [];
    let currentText = text;
    
    for (const separator of itemSeparators) {
        const splitParts = currentText.split(separator);
        if (splitParts.length > 1) {
            parts.push(...splitParts.filter(p => p.trim()));
            currentText = '';
            break;
        }
    }
    
    if (currentText) {
        parts.push(currentText);
    }
    
    // Enhanced patterns for quantity and price
    for (const part of parts) {
        const trimmedPart = part.trim();
        if (!trimmedPart) continue;
        
        let quantity = 1;
        let unitPrice = 0;
        let name = trimmedPart;
        
        // Enhanced quantity patterns
        const quantityPatterns = [
            /(\d+(?:\.\d+)?)\s*(?:个|件|套|份|台|辆|本|张|块|瓶|盒|箱|只|支|双)/,
            /(?:数量|共|买了|添加|要|需要|来|给我|我要|请给我)\s*(\d+(?:\.\d+)?|[零一二三四五六七八九十百千万壹贰叁肆伍陆柒捌玖拾佰仟]+)/,
            /(\d+(?:\.\d+)?|[零一二三四五六七八九十百千万壹贰叁肆伍陆柒捌玖拾佰仟]+)\s*(?:个|件|套|份|台|辆|本|张|块|瓶|盒|箱|只|支|双)/,
            /(?:一|二|三|四|五|六|七|八|九|十)+(?:个|件|套|份|台|辆)/,
        ];
        
        for (const pattern of quantityPatterns) {
            const match = trimmedPart.match(pattern);
            if (match) {
                const quantityStr = match[1] || match[0];
                if (/^\d+(\.\d+)?$/.test(quantityStr)) {
                    quantity = parseFloat(quantityStr);
                } else {
                    quantity = parseChineseNumber(quantityStr);
                }
                if (quantity === 0) quantity = 1;
                name = name.replace(match[0], '').trim();
                break;
            }
        }
        
        // Enhanced price patterns
        const pricePatterns = [
            /(?:单价|价格|每个|每件|每份|每台|每辆|每本|每张|每块|每瓶|每盒|每箱|每只|每支|每双)\s*(\d+(?:\.\d+)?)/,
            /(?:单价|价格|每个|每件|每份|每台|每辆|每本|每张|每块|每瓶|每盒|每箱)\s*([零一二三四五六七八九十百千万壹贰叁肆伍陆柒捌玖拾佰仟]+)/,
            /(\d+(?:\.\d+)?)\s*(?:元|块|美元|欧元|英镑|人民币|块钱|元钱|美金)/,
            /(\d+(?:\.\d+)?)\s*元/,
            /(?:价值|多少钱|价格是|售价)\s*(\d+(?:\.\d+)?)/,
        ];
        
        for (const pattern of pricePatterns) {
            const match = trimmedPart.match(pattern);
            if (match) {
                const priceStr = match[1];
                if (/^\d+(\.\d+)?$/.test(priceStr)) {
                    unitPrice = parseFloat(priceStr);
                } else {
                    unitPrice = parseChineseNumber(priceStr);
                }
                name = name.replace(match[0], '').trim();
                break;
            }
        }
        
        // Enhanced name cleaning
        name = name
            .replace(/^(?:添加|新增|录入|记录|我要|我需要|请添加|请录入|帮我|给我|来|请给我|我想买|我需要买|我要添加)/, '')
            .replace(/^(?:一个|一件|一套|一份|一台|一辆|一本|一张|一块|一瓶|一盒|一箱|一只|一支|一双)/, '')
            .replace(/^(?:的|了|啊|哦|嗯|哈|呀|呢|吧|吗)/, '')
            .trim();
        
        if (name || unitPrice > 0) {
            items.push({
                name: name || '未命名商品',
                quantity: Math.max(1, quantity),
                unitPrice: Math.max(0, unitPrice),
                description: '',
            });
        }
    }
    
    return items;
};

// Audio visualizer component
const AudioVisualizer: React.FC<{ isListening: boolean }> = ({ isListening }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const animationRef = useRef<number>();
    const barsRef = useRef<number[]>(Array(20).fill(2));

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const animate = () => {
            if (!isListening) {
                // Reset to idle state
                ctx.fillStyle = 'transparent';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                return;
            }

            ctx.fillStyle = 'transparent';
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            const barCount = 20;
            const barWidth = canvas.width / barCount - 2;
            const centerY = canvas.height / 2;

            for (let i = 0; i < barCount; i++) {
                // Create animated bars
                const barHeight = isListening 
                    ? Math.random() * 40 + 10
                    : 2;
                
                barsRef.current[i] = barsRef.current[i] * 0.7 + barHeight * 0.3;
                
                const currentHeight = barsRef.current[i];
                
                // Gradient color
                const gradient = ctx.createLinearGradient(0, centerY - currentHeight, 0, centerY + currentHeight);
                gradient.addColorStop(0, '#3b82f6');
                gradient.addColorStop(0.5, '#8b5cf6');
                gradient.addColorStop(1, '#ec4899');
                
                ctx.fillStyle = gradient;
                
                // Draw bar (mirrored from center)
                const x = i * (barWidth + 2);
                ctx.fillRect(x, centerY - currentHeight / 2, barWidth, currentHeight);
                
                // Rounded corners
                ctx.beginPath();
                ctx.arc(x + barWidth / 2, centerY - currentHeight / 2, barWidth / 2, Math.PI, 0);
                ctx.fill();
                ctx.beginPath();
                ctx.arc(x + barWidth / 2, centerY + currentHeight / 2, barWidth / 2, 0, Math.PI);
                ctx.fill();
            }

            animationRef.current = requestAnimationFrame(animate);
        };

        animate();

        return () => {
            if (animationRef.current) {
                cancelAnimationFrame(animationRef.current);
            }
        };
    }, [isListening]);

    return (
        <canvas
            ref={canvasRef}
            width={200}
            height={60}
            className="w-full h-12 opacity-80"
        />
    );
};

const VoiceInput = ({ onItemsParsed }: VoiceInputProps) => {
    const { _t } = useTranslationContext();
    const [isOpen, setIsOpen] = useState(false);
    const [isListening, setIsListening] = useState(false);
    const [transcript, setTranscript] = useState('');
    const [interimTranscript, setInterimTranscript] = useState('');
    const [parsedItems, setParsedItems] = useState<ParsedVoiceItem[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [isSupported, setIsSupported] = useState(true);
    const [activeTab, setActiveTab] = useState('voice');
    const [history, setHistory] = useState<VoiceHistoryItem[]>([]);
    const [isSpeaking, setIsSpeaking] = useState(false);
    const [speechSupported, setSpeechSupported] = useState(false);
    const [showShortcuts, setShowShortcuts] = useState(false);
    const [editingItemIndex, setEditingItemIndex] = useState<number | null>(null);
    
    const recognitionRef = useRef<any>(null);
    const isListeningRef = useRef(false);
    const speechSynthesisRef = useRef<SpeechSynthesis | null>(null);

    // Check speech synthesis support
    useEffect(() => {
        if (typeof window !== 'undefined') {
            setSpeechSupported('speechSynthesis' in window);
            speechSynthesisRef.current = window.speechSynthesis;
        }
    }, []);

    // Load history from localStorage
    useEffect(() => {
        try {
            const savedHistory = localStorage.getItem('voiceInputHistory');
            if (savedHistory) {
                setHistory(JSON.parse(savedHistory));
            }
        } catch (e) {
            console.log('Failed to load voice history:', e);
        }
    }, []);

    // Save history to localStorage
    useEffect(() => {
        try {
            localStorage.setItem('voiceInputHistory', JSON.stringify(history.slice(0, 20)));
        } catch (e) {
            console.log('Failed to save voice history:', e);
        }
    }, [history]);

    // Keyboard shortcuts
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (!isOpen) return;

            // Ctrl+Space or Cmd+Space to toggle listening
            if ((e.ctrlKey || e.metaKey) && e.code === 'Space') {
                e.preventDefault();
                if (isListening) {
                    stopListening();
                } else {
                    startListening();
                }
            }

            // Escape to close
            if (e.code === 'Escape') {
                setIsOpen(false);
            }

            // Ctrl+Enter to confirm
            if ((e.ctrlKey || e.metaKey) && e.code === 'Enter' && parsedItems.length > 0) {
                e.preventDefault();
                confirmItems();
            }

            // ? to show shortcuts
            if (e.key === '?' && !e.ctrlKey && !e.metaKey) {
                e.preventDefault();
                setShowShortcuts(prev => !prev);
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, isListening, parsedItems.length]);

    const initRecognition = useCallback(() => {
        try {
            const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition;
            
            if (!SpeechRecognitionAPI) {
                setIsSupported(false);
                setError(_t('voiceInput.notSupported') || '您的浏览器不支持语音识别功能，请使用 Chrome 浏览器。');
                return null;
            }
            
            const recognition = new SpeechRecognitionAPI();
            recognition.continuous = true;
            recognition.interimResults = true;
            recognition.lang = 'zh-CN';
            
            recognition.onresult = (event: SpeechRecognitionEvent) => {
                let interim = '';
                let final = '';
                
                for (let i = event.resultIndex; i < event.results.length; i++) {
                    const transcriptText = event.results[i][0].transcript;
                    if (event.results[i].isFinal) {
                        final += transcriptText;
                    } else {
                        interim += transcriptText;
                    }
                }
                
                if (final) {
                    setTranscript(prev => prev + final);
                }
                setInterimTranscript(interim);
            };
            
            recognition.onerror = (event: any) => {
                console.error('Speech recognition error:', event.error);
                let errorMessage = _t('voiceInput.error') || '语音识别出错';
                
                switch (event.error) {
                    case 'not-allowed':
                        errorMessage = _t('voiceInput.microphoneDenied') || '请允许麦克风权限后重试';
                        break;
                    case 'audio-capture':
                        errorMessage = _t('voiceInput.noMicrophone') || '未检测到麦克风设备';
                        break;
                    case 'network':
                        errorMessage = _t('voiceInput.networkError') || '网络连接错误，请检查网络';
                        break;
                }
                
                setError(errorMessage);
                setIsListening(false);
                isListeningRef.current = false;
            };
            
            recognition.onend = () => {
                if (isListeningRef.current) {
                    try {
                        recognition.start();
                    } catch (e) {
                        console.log('Restart failed:', e);
                    }
                }
            };
            
            return recognition;
        } catch (err) {
            console.error('Failed to initialize speech recognition:', err);
            setIsSupported(false);
            setError(_t('voiceInput.initFailed') || '语音识别初始化失败');
            return null;
        }
    }, [_t]);

    const startListening = useCallback(() => {
        setError(null);
        setTranscript('');
        setInterimTranscript('');
        setParsedItems([]);
        
        if (!recognitionRef.current) {
            recognitionRef.current = initRecognition();
            if (!recognitionRef.current) return;
        }
        
        try {
            recognitionRef.current.start();
            setIsListening(true);
            isListeningRef.current = true;
        } catch (err) {
            console.error('Failed to start recognition:', err);
            try {
                recognitionRef.current.stop();
                recognitionRef.current.start();
                setIsListening(true);
                isListeningRef.current = true;
            } catch (e2) {
                setError(_t('voiceInput.startFailed') || '无法启动语音识别，请重试');
            }
        }
    }, [initRecognition, _t]);

    const stopListening = useCallback(() => {
        if (recognitionRef.current) {
            isListeningRef.current = false;
            try {
                recognitionRef.current.stop();
            } catch (e) {
                console.log('Stop failed:', e);
            }
        }
        setIsListening(false);
        setInterimTranscript('');
    }, []);

    const parseTranscript = useCallback(() => {
        const text = transcript;
        if (!text.trim()) {
            setError(_t('voiceInput.emptyText') || '请先录入语音内容');
            return;
        }
        
        const items = parseVoiceText(text);
        if (items.length === 0) {
            setError(_t('voiceInput.noItemsParsed') || '未能识别出商品信息，请重新录入');
            return;
        }
        
        setParsedItems(items);
        setError(null);

        // Save to history
        const historyItem: VoiceHistoryItem = {
            id: Date.now().toString(),
            text: text,
            timestamp: Date.now(),
            items: items,
        };
        setHistory(prev => [historyItem, ...prev].slice(0, 20));
    }, [transcript, _t]);

    const speakText = useCallback((text: string) => {
        if (!speechSynthesisRef.current || !speechSupported) return;
        
        try {
            speechSynthesisRef.current.cancel();
            
            const utterance = new SpeechSynthesisUtterance(text);
            utterance.lang = 'zh-CN';
            utterance.rate = 0.9;
            utterance.pitch = 1;
            
            utterance.onstart = () => setIsSpeaking(true);
            utterance.onend = () => setIsSpeaking(false);
            utterance.onerror = () => setIsSpeaking(false);
            
            speechSynthesisRef.current.speak(utterance);
        } catch (e) {
            console.error('Speech synthesis error:', e);
            setIsSpeaking(false);
        }
    }, [speechSupported]);

    const stopSpeaking = useCallback(() => {
        if (speechSynthesisRef.current) {
            speechSynthesisRef.current.cancel();
            setIsSpeaking(false);
        }
    }, []);

    const confirmItems = useCallback(() => {
        if (parsedItems.length === 0) return;
        onItemsParsed(parsedItems);
        setIsOpen(false);
        setTranscript('');
        setParsedItems([]);
        setError(null);
    }, [parsedItems, onItemsParsed]);

    const removeItem = useCallback((index: number) => {
        setParsedItems(prev => prev.filter((_, i) => i !== index));
    }, []);

    const updateItem = useCallback((index: number, field: keyof ParsedVoiceItem, value: string | number) => {
        setParsedItems(prev => prev.map((item, i) => {
            if (i !== index) return item;
            if (field === 'quantity' || field === 'unitPrice') {
                return { ...item, [field]: Number(value) || 0 };
            }
            return { ...item, [field]: value };
        }));
    }, []);

    const loadFromHistory = useCallback((historyItem: VoiceHistoryItem) => {
        setTranscript(historyItem.text);
        setParsedItems(historyItem.items);
        setActiveTab('voice');
        setError(null);
    }, []);

    const clearHistory = useCallback(() => {
        setHistory([]);
        try {
            localStorage.removeItem('voiceInputHistory');
        } catch (e) {
            console.log('Failed to clear history:', e);
        }
    }, []);

    const resetAll = useCallback(() => {
        setTranscript('');
        setInterimTranscript('');
        setParsedItems([]);
        setError(null);
        setEditingItemIndex(null);
    }, []);

    useEffect(() => {
        return () => {
            if (recognitionRef.current) {
                isListeningRef.current = false;
                try {
                    recognitionRef.current.stop();
                } catch (e) {
                    console.log('Cleanup stop failed:', e);
                }
            }
            stopSpeaking();
        };
    }, [stopSpeaking]);

    useEffect(() => {
        if (!isOpen) {
            stopListening();
            resetAll();
            setActiveTab('voice');
            setShowShortcuts(false);
        }
    }, [isOpen, stopListening, resetAll]);

    return (
        <>
            <TooltipProvider>
                <Tooltip>
                    <TooltipTrigger asChild>
                        <Button
                            variant="secondary"
                            className="flex gap-2"
                            onClick={() => setIsOpen(true)}
                        >
                            <Mic className="h-4 w-4" />
                            {_t('voiceInput.voiceInput') || '语音录入'}
                            <Badge variant="secondary" className="ml-1 px-1.5 py-0 text-xs bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300">
                                AI
                            </Badge>
                        </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                        <p>{_t('voiceInput.tooltip') || '使用语音识别快速录入商品明细 (Ctrl+Space)'}</p>
                    </TooltipContent>
                </Tooltip>
            </TooltipProvider>

            <Dialog open={isOpen} onOpenChange={setIsOpen}>
                <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <div className="p-2 bg-gradient-to-br from-blue-500 to-purple-600 rounded-lg">
                                <Mic className="h-5 w-5 text-white" />
                            </div>
                            <div>
                                <span className="text-lg">{_t('voiceInput.title') || '语音录入商品明细'}</span>
                                <p className="text-xs text-gray-500 dark:text-gray-400 font-normal">
                                    按 <kbd className="px-1.5 py-0.5 bg-gray-100 dark:bg-gray-800 rounded text-xs">?</kbd> 查看快捷键
                                </p>
                            </div>
                        </DialogTitle>
                        <DialogDescription>
                            {_t('voiceInput.description') || '点击录音按钮开始说话，系统将自动识别并解析商品信息。'}
                        </DialogDescription>
                    </DialogHeader>

                    {/* Shortcuts Help */}
                    {showShortcuts && (
                        <div className="p-4 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg">
                            <div className="flex items-center justify-between mb-2">
                                <h4 className="text-sm font-medium text-blue-700 dark:text-blue-300">
                                    <Keyboard className="h-4 w-4 inline mr-1" />
                                    键盘快捷键
                                </h4>
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setShowShortcuts(false)}
                                    className="h-6 px-2"
                                >
                                    <X className="h-3 w-3" />
                                </Button>
                            </div>
                            <div className="grid grid-cols-2 gap-2 text-sm">
                                <div className="flex items-center gap-2">
                                    <kbd className="px-2 py-0.5 bg-gray-100 dark:bg-gray-800 rounded text-xs">Ctrl/Cmd + Space</kbd>
                                    <span className="text-gray-600 dark:text-gray-400">开始/停止录音</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <kbd className="px-2 py-0.5 bg-gray-100 dark:bg-gray-800 rounded text-xs">Ctrl/Cmd + Enter</kbd>
                                    <span className="text-gray-600 dark:text-gray-400">确认添加</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <kbd className="px-2 py-0.5 bg-gray-100 dark:bg-gray-800 rounded text-xs">Esc</kbd>
                                    <span className="text-gray-600 dark:text-gray-400">关闭窗口</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <kbd className="px-2 py-0.5 bg-gray-100 dark:bg-gray-800 rounded text-xs">?</kbd>
                                    <span className="text-gray-600 dark:text-gray-400">显示/隐藏快捷键</span>
                                </div>
                            </div>
                        </div>
                    )}

                    <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                        <TabsList className="grid w-full grid-cols-3">
                            <TabsTrigger value="voice" className="flex items-center gap-1">
                                <Mic className="h-4 w-4" />
                                语音输入
                            </TabsTrigger>
                            <TabsTrigger value="manual" className="flex items-center gap-1">
                                <Edit3 className="h-4 w-4" />
                                手动输入
                            </TabsTrigger>
                            <TabsTrigger value="history" className="flex items-center gap-1">
                                <History className="h-4 w-4" />
                                历史记录
                                {history.length > 0 && (
                                    <Badge variant="secondary" className="ml-1 px-1 py-0 text-xs">
                                        {history.length}
                                    </Badge>
                                )}
                            </TabsTrigger>
                        </TabsList>

                        <TabsContent value="voice" className="space-y-4 mt-4">
                            {error && (
                                <div className="flex items-center gap-2 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-red-600 dark:text-red-400">
                                    <AlertCircle className="h-4 w-4 flex-shrink-0" />
                                    <p className="text-sm">{error}</p>
                                </div>
                            )}

                            {!isSupported && (
                                <div className="p-4 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg">
                                    <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
                                        <AlertCircle className="h-4 w-4" />
                                        <p className="text-sm font-medium">
                                            {_t('voiceInput.browserHint') || '浏览器不支持语音识别'}
                                        </p>
                                    </div>
                                    <p className="mt-2 text-sm text-amber-700 dark:text-amber-300">
                                        {_t('voiceInput.useChrome') || '请使用 Chrome 浏览器以使用语音识别功能，或手动在下方输入文本进行解析。'}
                                    </p>
                                    <Button
                                        variant="secondary"
                                        size="sm"
                                        onClick={() => setActiveTab('manual')}
                                        className="mt-3"
                                    >
                                        <Edit3 className="h-4 w-4 mr-2" />
                                        切换到手动输入
                                    </Button>
                                </div>
                            )}

                            {/* Voice Recording Section */}
                            <div className="flex flex-col items-center gap-4 p-6 bg-gradient-to-br from-gray-50 to-blue-50 dark:from-gray-900 dark:to-gray-800 rounded-xl border border-gray-200 dark:border-gray-700">
                                {/* Audio Visualizer */}
                                <div className="w-full max-w-xs">
                                    <AudioVisualizer isListening={isListening} />
                                </div>

                                {/* Main Microphone Button */}
                                <div className="relative">
                                    <Button
                                        variant={isListening ? "destructive" : "default"}
                                        size="lg"
                                        className={`w-24 h-24 rounded-full transition-all duration-300 shadow-lg ${
                                            isListening 
                                                ? 'animate-pulse bg-gradient-to-br from-red-500 to-red-600 hover:from-red-600 hover:to-red-700 shadow-red-200 dark:shadow-red-900/50' 
                                                : 'bg-gradient-to-br from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700 shadow-blue-200 dark:shadow-blue-900/50'
                                        }`}
                                        onClick={isListening ? stopListening : startListening}
                                    >
                                        {isListening ? (
                                            <MicOff className="h-10 w-10" />
                                        ) : (
                                            <Mic className="h-10 w-10" />
                                        )}
                                    </Button>
                                    
                                    {/* Animated ring when listening */}
                                    {isListening && (
                                        <>
                                            <div className="absolute inset-0 rounded-full border-4 border-red-400 animate-ping opacity-30" />
                                            <div className="absolute inset-0 rounded-full border-2 border-red-300 animate-pulse opacity-50" />
                                        </>
                                    )}
                                </div>
                                
                                {/* Status Text */}
                                <div className="text-center">
                                    {isListening ? (
                                        <div className="flex items-center gap-2 text-red-600 dark:text-red-400">
                                            <Loader2 className="h-4 w-4 animate-spin" />
                                            <span className="text-sm font-medium">
                                                {_t('voiceInput.listening') || '正在聆听...'}
                                            </span>
                                        </div>
                                    ) : (
                                        <p className="text-sm text-gray-500 dark:text-gray-400">
                                            点击麦克风按钮开始录音
                                        </p>
                                    )}
                                    
                                    {interimTranscript && (
                                        <p className="mt-2 text-sm text-gray-500 dark:text-gray-400 italic max-w-md">
                                            "{interimTranscript}"
                                        </p>
                                    )}
                                </div>
                            </div>

                            {/* Transcript Display */}
                            {transcript && !isListening && (
                                <div className="space-y-3">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                            <label className="text-sm font-medium">
                                                {_t('voiceInput.transcript') || '识别文本'}
                                            </label>
                                            {speechSupported && (
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={isSpeaking ? stopSpeaking : () => speakText(transcript)}
                                                    className="h-6 px-2"
                                                >
                                                    {isSpeaking ? (
                                                        <VolumeX className="h-3 w-3 mr-1" />
                                                    ) : (
                                                        <Volume2 className="h-3 w-3 mr-1" />
                                                    )}
                                                    {isSpeaking ? '停止' : '播放'}
                                                </Button>
                                            )}
                                        </div>
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            onClick={resetAll}
                                            className="h-6 px-2 text-xs"
                                        >
                                            <X className="h-3 w-3 mr-1" />
                                            {_t('voiceInput.clear') || '清除'}
                                        </Button>
                                    </div>
                                    <div className="relative">
                                        <Textarea
                                            value={transcript}
                                            onChange={(e) => setTranscript(e.target.value)}
                                            className="min-h-[100px] text-sm p-4 bg-gray-50 dark:bg-gray-900 border-2 border-gray-200 dark:border-gray-700 rounded-lg focus:border-blue-500 dark:focus:border-blue-400 transition-colors"
                                            placeholder="编辑识别结果..."
                                        />
                                        <Badge 
                                            variant="secondary" 
                                            className="absolute top-2 right-2 text-xs bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300"
                                        >
                                            可编辑
                                        </Badge>
                                    </div>
                                </div>
                            )}

                            {/* Action Buttons */}
                            {transcript && !isListening && (
                                <div className="flex flex-wrap gap-2">
                                    <Button
                                        variant="secondary"
                                        onClick={startListening}
                                        className="flex-1 min-w-[120px]"
                                    >
                                        <Mic className="h-4 w-4 mr-2" />
                                        {_t('voiceInput.continueRecording') || '继续录音'}
                                    </Button>
                                    <Button
                                        onClick={parseTranscript}
                                        className="flex-1 min-w-[120px] bg-gradient-to-r from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700"
                                    >
                                        <Sparkles className="h-4 w-4 mr-2" />
                                        {_t('voiceInput.parse') || '解析商品'}
                                    </Button>
                                </div>
                            )}
                        </TabsContent>

                        <TabsContent value="manual" className="space-y-4 mt-4">
                            <div className="space-y-3">
                                <div className="flex items-center gap-2">
                                    <label className="text-sm font-medium">
                                        {_t('voiceInput.manualInput') || '手动输入文本'}
                                    </label>
                                    <Badge variant="secondary" className="text-xs">
                                        支持自然语言
                                    </Badge>
                                </div>
                                
                                <div className="p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg">
                                    <p className="text-sm text-blue-700 dark:text-blue-300 mb-2">
                                        <strong>输入示例：</strong>
                                    </p>
                                    <div className="space-y-1 text-xs text-blue-600 dark:text-blue-400">
                                        <p>• 苹果 3 个 单价 5 元</p>
                                        <p>• 笔记本电脑 两台 价格 八千</p>
                                        <p>• 鼠标一个单价25元，键盘一个单价150元</p>
                                    </div>
                                </div>

                                <Textarea
                                    placeholder={_t('voiceInput.manualPlaceholder') || '例如：苹果3个单价5元，笔记本电脑2台单价8000元'}
                                    value={transcript}
                                    onChange={(e) => setTranscript(e.target.value)}
                                    className="min-h-[150px] text-sm"
                                />

                                {speechSupported && transcript && (
                                    <div className="flex justify-end">
                                        <Button
                                            variant="secondary"
                                            size="sm"
                                            onClick={isSpeaking ? stopSpeaking : () => speakText(transcript)}
                                        >
                                            {isSpeaking ? (
                                                <VolumeX className="h-4 w-4 mr-2" />
                                            ) : (
                                                <Volume2 className="h-4 w-4 mr-2" />
                                            )}
                                            {isSpeaking ? '停止播放' : '播放语音'}
                                        </Button>
                                    </div>
                                )}

                                <Button
                                    onClick={parseTranscript}
                                    className="w-full bg-gradient-to-r from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700"
                                    disabled={!transcript.trim()}
                                >
                                    <Sparkles className="h-4 w-4 mr-2" />
                                    {_t('voiceInput.parse') || '解析商品'}
                                </Button>
                            </div>
                        </TabsContent>

                        <TabsContent value="history" className="space-y-4 mt-4">
                            {history.length === 0 ? (
                                <div className="flex flex-col items-center justify-center py-12 text-center">
                                    <History className="h-12 w-12 text-gray-300 dark:text-gray-600 mb-4" />
                                    <p className="text-gray-500 dark:text-gray-400 mb-2">
                                        暂无历史记录
                                    </p>
                                    <p className="text-sm text-gray-400 dark:text-gray-500">
                                        使用语音或手动输入解析商品后，记录将保存在这里
                                    </p>
                                    <Button
                                        variant="secondary"
                                        onClick={() => setActiveTab('voice')}
                                        className="mt-4"
                                    >
                                        <Mic className="h-4 w-4 mr-2" />
                                        开始使用
                                    </Button>
                                </div>
                            ) : (
                                <>
                                    <div className="flex items-center justify-between">
                                        <p className="text-sm text-gray-500 dark:text-gray-400">
                                            最近 {history.length} 条记录
                                        </p>
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            onClick={clearHistory}
                                            className="h-8 px-2 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
                                        >
                                            <Trash2 className="h-4 w-4 mr-1" />
                                            清空历史
                                        </Button>
                                    </div>
                                    
                                    <div className="space-y-2 max-h-[400px] overflow-y-auto pr-2">
                                        {history.map((item) => (
                                            <div
                                                key={item.id}
                                                className="p-3 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors cursor-pointer group"
                                                onClick={() => loadFromHistory(item)}
                                            >
                                                <div className="flex items-start justify-between">
                                                    <div className="flex-1 min-w-0">
                                                        <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">
                                                            "{item.text}"
                                                        </p>
                                                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                                                            {new Date(item.timestamp).toLocaleString('zh-CN')}
                                                        </p>
                                                    </div>
                                                    <Badge variant="secondary" className="ml-2 flex-shrink-0">
                                                        {item.items.length} 项
                                                    </Badge>
                                                </div>
                                                
                                                <div className="mt-2 flex flex-wrap gap-1">
                                                    {item.items.slice(0, 3).map((parsedItem, idx) => (
                                                        <Badge 
                                                            key={idx} 
                                                            variant="outline" 
                                                            className="text-xs bg-white dark:bg-gray-800"
                                                        >
                                                            {parsedItem.name} × {parsedItem.quantity}
                                                        </Badge>
                                                    ))}
                                                    {item.items.length > 3 && (
                                                        <Badge variant="outline" className="text-xs">
                                                            +{item.items.length - 3}
                                                        </Badge>
                                                    )}
                                                </div>
                                                
                                                <div className="mt-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                                    <Button
                                                        variant="secondary"
                                                        size="sm"
                                                        className="w-full text-xs h-7"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            loadFromHistory(item);
                                                        }}
                                                    >
                                                        <RefreshCw className="h-3 w-3 mr-1" />
                                                        加载此记录
                                                    </Button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </>
                            )}
                        </TabsContent>
                    </Tabs>

                    {/* Parsed Items Section */}
                    {parsedItems.length > 0 && (
                        <div className="space-y-3 pt-4 border-t border-gray-200 dark:border-gray-700">
                            <div className="flex items-center justify-between">
                                <h3 className="text-sm font-medium flex items-center gap-2">
                                    {_t('voiceInput.parsedItems') || '解析结果'}
                                    <Badge variant="secondary" className="ml-2 bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300">
                                        {parsedItems.length} 项商品
                                    </Badge>
                                </h3>
                                <div className="text-xs text-gray-500 dark:text-gray-400">
                                    总计: <span className="font-medium">{parsedItems.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0).toFixed(2)}</span> 元
                                </div>
                            </div>
                            
                            <div className="space-y-2">
                                {parsedItems.map((item, index) => (
                                    <div
                                        key={index}
                                        className={`p-4 rounded-lg border transition-all ${
                                            editingItemIndex === index
                                                ? 'bg-blue-50 dark:bg-blue-900/20 border-blue-300 dark:border-blue-700 shadow-sm'
                                                : 'bg-gray-50 dark:bg-gray-900 border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between mb-3">
                                            <div className="flex items-center gap-2">
                                                <Badge variant="secondary" className="text-xs">
                                                    {_t('voiceInput.item') || '商品'} #{index + 1}
                                                </Badge>
                                                {item.unitPrice > 0 && item.quantity > 0 && (
                                                    <Badge 
                                                        variant="secondary" 
                                                        className="text-xs bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-300"
                                                    >
                                                        小计: {(item.quantity * item.unitPrice).toFixed(2)} 元
                                                    </Badge>
                                                )}
                                            </div>
                                            <div className="flex items-center gap-1">
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={() => setEditingItemIndex(editingItemIndex === index ? null : index)}
                                                    className="h-7 px-2"
                                                >
                                                    <Edit3 className="h-3.5 w-3.5" />
                                                </Button>
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={() => removeItem(index)}
                                                    className="h-7 px-2 text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20"
                                                >
                                                    <X className="h-3.5 w-3.5" />
                                                </Button>
                                            </div>
                                        </div>
                                        
                                        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                                            <div className="md:col-span-2">
                                                <label className="text-xs text-gray-500 dark:text-gray-400 mb-1 block">
                                                    {_t('form.steps.lineItems.name') || '商品名称'}
                                                </label>
                                                <input
                                                    type="text"
                                                    value={item.name}
                                                    onChange={(e) => updateItem(index, 'name', e.target.value)}
                                                    className="w-full h-9 px-3 text-sm border border-gray-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                                                    placeholder="商品名称"
                                                />
                                            </div>
                                            <div>
                                                <label className="text-xs text-gray-500 dark:text-gray-400 mb-1 block">
                                                    {_t('form.steps.lineItems.quantity') || '数量'}
                                                </label>
                                                <input
                                                    type="number"
                                                    min="1"
                                                    value={item.quantity}
                                                    onChange={(e) => updateItem(index, 'quantity', e.target.value)}
                                                    className="w-full h-9 px-3 text-sm border border-gray-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                                                />
                                            </div>
                                            <div>
                                                <label className="text-xs text-gray-500 dark:text-gray-400 mb-1 block">
                                                    {_t('form.steps.lineItems.rate') || '单价 (元)'}
                                                </label>
                                                <input
                                                    type="number"
                                                    min="0"
                                                    step="0.01"
                                                    value={item.unitPrice}
                                                    onChange={(e) => updateItem(index, 'unitPrice', e.target.value)}
                                                    className="w-full h-9 px-3 text-sm border border-gray-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                                                />
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    <DialogFooter className="flex flex-col sm:flex-row gap-2 mt-6 pt-4 border-t border-gray-200 dark:border-gray-700">
                        <Button
                            variant="ghost"
                            onClick={() => {
                                setIsOpen(false);
                                resetAll();
                            }}
                            className="flex-1 sm:flex-none order-2 sm:order-1"
                        >
                            {_t('voiceInput.cancel') || '取消'}
                        </Button>
                        
                        {parsedItems.length > 0 && (
                            <>
                                <Button
                                    variant="secondary"
                                    onClick={() => {
                                        setParsedItems([]);
                                        setError(null);
                                    }}
                                    className="flex-1 sm:flex-none order-1 sm:order-2"
                                >
                                    <RefreshCw className="h-4 w-4 mr-2" />
                                    重新解析
                                </Button>
                                <Button
                                    onClick={confirmItems}
                                    className="flex-1 sm:flex-none order-3 bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-600 hover:to-emerald-700 shadow-lg shadow-green-200 dark:shadow-green-900/30"
                                >
                                    <Check className="h-4 w-4 mr-2" />
                                    {_t('voiceInput.confirm') || '确认添加'} ({parsedItems.length})
                                </Button>
                            </>
                        )}
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
};

export default VoiceInput;
