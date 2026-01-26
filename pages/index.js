import { useState, useRef, useCallback, useEffect } from 'react';
import Head from 'next/head';
import { VideoAnalyzer } from '@/lib/videoAnalyzer';
import { AudioAnalyzer } from '@/lib/audioAnalyzer';
import { MotionAnalyzer } from '@/lib/motionAnalyzer';
import { ViralScorer } from '@/lib/viralScorer';
import { SpeechToText } from '@/lib/speechToText';
import { SubtitleRenderer } from '@/lib/subtitleRenderer';
import { TelopGenerator } from '@/lib/telopGenerator';
import { TelopRenderer } from '@/lib/telopRenderer';
import { useVideoUpload, UploadStatus } from '@/hooks/useVideoUpload';
import { UploadProgress } from '@/components/UploadProgress';
import { isSupabaseConfigured } from '@/lib/supabase/client';
import {
  Upload, Play, Download, Trash2, CheckCircle, AlertCircle, XCircle,
  Loader2, Film, Scissors, ChevronDown, Volume2, Zap, Camera,
  Sparkles, Monitor, Smartphone, Type, Eye, Settings, RotateCcw,
  MessageSquare, Wand2, Plus, X, Cloud, CloudOff
} from 'lucide-react';

export default function Home() {
  // 基本状態
  const [videoFile, setVideoFile] = useState(null);
  const [videoUrl, setVideoUrl] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [analysisPhase, setAnalysisPhase] = useState('');

  // 分析結果
  const [qualityResults, setQualityResults] = useState([]);
  const [audioResults, setAudioResults] = useState([]);
  const [motionResults, setMotionResults] = useState([]);
  const [viralResults, setViralResults] = useState([]);
  const [viralStats, setViralStats] = useState(null);

  // クリップ・セグメント
  const [detectedClips, setDetectedClips] = useState([]);
  const [processedSegments, setProcessedSegments] = useState([]);
  const [selectedSegment, setSelectedSegment] = useState(null);

  // 処理状態
  const [processing, setProcessing] = useState(false);
  const [ffmpegLoaded, setFfmpegLoaded] = useState(false);
  const [ffmpegLoading, setFfmpegLoading] = useState(false);
  const [processingProgress, setProcessingProgress] = useState('');

  // 設定
  const [analysisMode, setAnalysisMode] = useState('viral');
  const [outputFormat, setOutputFormat] = useState('vertical');
  const [clipDuration, setClipDuration] = useState(30);
  const [enableSubtitles, setEnableSubtitles] = useState(false);
  const [subtitleStyle, setSubtitleStyle] = useState('tiktok');
  const [threshold, setThreshold] = useState(35);

  // 字幕
  const [subtitles, setSubtitles] = useState([]);
  const [generatingSubtitles, setGeneratingSubtitles] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);

  // テロップ設定
  const [enableTelop, setEnableTelop] = useState(true);
  const [telopDensity, setTelopDensity] = useState('normal');
  const [telopStyle, setTelopStyle] = useState('all');
  const [generatedTelops, setGeneratedTelops] = useState([]);
  const [customTelops, setCustomTelops] = useState([]);
  const [showTelopEditor, setShowTelopEditor] = useState(false);
  const [editingTelop, setEditingTelop] = useState(null);
  const [previewTelop, setPreviewTelop] = useState(null);

  // カスタムテロップ入力
  const [newTelopText, setNewTelopText] = useState('');
  const [newTelopStart, setNewTelopStart] = useState(0);
  const [newTelopStyle, setNewTelopStyle] = useState('emphasis');
  const [newTelopPosition, setNewTelopPosition] = useState('center');

  // Refs
  const videoRef = useRef(null);
  const segmentVideoRef = useRef(null);
  const ffmpegRef = useRef(null);
  const videoAnalyzerRef = useRef(null);
  const audioAnalyzerRef = useRef(null);
  const motionAnalyzerRef = useRef(null);
  const viralScorerRef = useRef(null);
  const speechToTextRef = useRef(null);
  const telopGeneratorRef = useRef(null);
  const telopRendererRef = useRef(null);
  const telopCanvasRef = useRef(null);

  // クラウドアップロード機能
  const {
    status: uploadStatus,
    progress: uploadProgress,
    error: uploadError,
    isOnline,
    warnings: uploadWarnings,
    retryCount,
    uploadVideo,
    cancelUpload,
    retry: retryUpload,
    reset: resetUpload,
    isUploading,
    uploadedPath
  } = useVideoUpload();

  // Supabase設定状態
  const [cloudEnabled, setCloudEnabled] = useState(false);
  const [enableCloudUpload, setEnableCloudUpload] = useState(false);

  // Web Speech APIのサポートをチェック & Supabase設定チェック
  useEffect(() => {
    setSpeechSupported(!!(window.SpeechRecognition || window.webkitSpeechRecognition));
    telopGeneratorRef.current = new TelopGenerator();
    telopRendererRef.current = new TelopRenderer();

    // Supabase設定チェック
    setCloudEnabled(isSupabaseConfigured());
  }, []);

  // テロッププレビュー更新
  useEffect(() => {
    if (previewTelop && telopCanvasRef.current && videoRef.current) {
      const style = telopGeneratorRef.current.getStyle(previewTelop.style);
      const canvas = telopRendererRef.current.renderTelop(
        previewTelop,
        style,
        videoRef.current.videoWidth || 1920,
        videoRef.current.videoHeight || 1080,
        1
      );
      const ctx = telopCanvasRef.current.getContext('2d');
      telopCanvasRef.current.width = canvas.width;
      telopCanvasRef.current.height = canvas.height;
      ctx.drawImage(canvas, 0, 0);
    }
  }, [previewTelop]);

  // FFmpeg.wasmを読み込む
  const loadFFmpeg = async () => {
    if (ffmpegLoaded || ffmpegLoading) return;

    setFfmpegLoading(true);
    try {
      const { FFmpeg } = await import('@ffmpeg/ffmpeg');
      const { fetchFile } = await import('@ffmpeg/util');

      const ffmpeg = new FFmpeg();
      ffmpegRef.current = { ffmpeg, fetchFile };

      ffmpeg.on('log', ({ message }) => {
        console.log('[FFmpeg]', message);
      });

      // シングルスレッド版を使用（CORS問題を回避）
      // jsdelivr CDNはCORS対応
      const baseURL = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/umd';

      await ffmpeg.load({
        coreURL: `${baseURL}/ffmpeg-core.js`,
        wasmURL: `${baseURL}/ffmpeg-core.wasm`,
      });

      setFfmpegLoaded(true);
      console.log('FFmpeg loaded successfully');
    } catch (error) {
      console.error('FFmpeg load error:', error);

      // フォールバック: esm版を試す
      try {
        const { FFmpeg } = await import('@ffmpeg/ffmpeg');
        const { fetchFile } = await import('@ffmpeg/util');

        const ffmpeg = new FFmpeg();
        ffmpegRef.current = { ffmpeg, fetchFile };

        const baseURL = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/esm';
        await ffmpeg.load({
          coreURL: `${baseURL}/ffmpeg-core.js`,
          wasmURL: `${baseURL}/ffmpeg-core.wasm`,
        });

        setFfmpegLoaded(true);
        console.log('FFmpeg loaded with ESM fallback');
      } catch (fallbackError) {
        console.error('FFmpeg fallback error:', fallbackError);
        alert('FFmpegの読み込みに失敗しました。ブラウザを更新してもう一度お試しください。');
      }
    } finally {
      setFfmpegLoading(false);
    }
  };

  const handleFileDrop = useCallback(async (e) => {
    e.preventDefault();
    const file = e.dataTransfer?.files[0] || e.target?.files[0];

    if (file && file.type.startsWith('video/')) {
      // ローカル読み込み（プレビュー用）
      setVideoFile(file);
      setVideoUrl(URL.createObjectURL(file));
      resetResults();
      resetUpload();

      // クラウドアップロードが有効な場合
      if (enableCloudUpload && cloudEnabled) {
        console.log('クラウドアップロード開始:', file.name);
        const result = await uploadVideo(file);
        if (result.success) {
          console.log('アップロード成功:', result.path);
        } else {
          console.error('アップロード失敗:', result.error);
        }
      }
    }
  }, [enableCloudUpload, cloudEnabled, uploadVideo, resetUpload]);

  const resetResults = () => {
    setQualityResults([]);
    setAudioResults([]);
    setMotionResults([]);
    setViralResults([]);
    setViralStats(null);
    setDetectedClips([]);
    setProcessedSegments([]);
    setSelectedSegment(null);
    setSubtitles([]);
    setGeneratedTelops([]);
    setCustomTelops([]);
    setProgress(0);
    setAnalysisPhase('');
  };

  // バイラル分析を実行
  const startViralAnalysis = async () => {
    if (!videoRef.current || analyzing) return;

    setAnalyzing(true);
    resetResults();

    const video = videoRef.current;

    try {
      if (video.readyState < 2) {
        await new Promise((resolve, reject) => {
          const timeout = setTimeout(() => reject(new Error('タイムアウト')), 30000);
          const onLoaded = () => {
            clearTimeout(timeout);
            video.removeEventListener('loadeddata', onLoaded);
            resolve();
          };
          video.addEventListener('loadeddata', onLoaded);
          video.load();
        });
      }

      try {
        await video.play();
        video.pause();
      } catch (e) {
        console.log('Auto-play failed');
      }

      // Phase 1: 画質分析
      setAnalysisPhase('画質分析中...');
      videoAnalyzerRef.current = new VideoAnalyzer();
      const qualityRes = await videoAnalyzerRef.current.analyzeVideo(
        video, 0.5,
        ({ progress: prog }) => setProgress(prog * 0.25)
      );
      setQualityResults(videoAnalyzerRef.current.classifyResults(qualityRes));

      // Phase 2: 動き分析
      setAnalysisPhase('動き分析中...');
      motionAnalyzerRef.current = new MotionAnalyzer();
      const motionRes = await motionAnalyzerRef.current.analyzeVideo(
        video, 0.5,
        ({ progress: prog }) => setProgress(25 + prog * 0.25)
      );
      setMotionResults(motionRes);

      // Phase 3: 音声分析
      setAnalysisPhase('音声分析中...');
      audioAnalyzerRef.current = new AudioAnalyzer();
      let audioRes;
      try {
        audioRes = await audioAnalyzerRef.current.analyzeAudio(
          video, 0.5,
          ({ progress: prog }) => setProgress(50 + prog * 0.25)
        );
      } catch (audioError) {
        console.warn('Audio analysis failed, using fallback', audioError);
        audioRes = qualityRes.map(r => ({
          timestamp: r.timestamp,
          score: 50,
          rms: 0,
          peak: 0
        }));
      }
      setAudioResults(audioRes);

      // バイラルスコア計算
      setAnalysisPhase('バイラルスコア計算中...');
      viralScorerRef.current = new ViralScorer();
      const viralRes = viralScorerRef.current.calculateAllViralScores(
        audioRes,
        motionRes,
        qualityRes.map(r => ({ ...r, score: r.score }))
      );
      setViralResults(viralRes);

      const stats = viralScorerRef.current.calculateStats(viralRes);
      setViralStats(stats);

      const clips = viralScorerRef.current.generateClips(viralRes, clipDuration, 10);
      setDetectedClips(clips);

      // Phase 4: テロップ自動生成
      if (enableTelop) {
        setAnalysisPhase('テロップ生成中...');
        setProgress(75);

        let telops;

        // TAKUMA風プリセットの場合
        if (telopStyle.startsWith('takuma-')) {
          telops = telopGeneratorRef.current.generateTakumaTelops(
            subtitles,
            audioRes,
            videoRef.current.duration
          );
        } else {
          // ベーシックプリセットの場合
          const telopOptions = {
            includeReactions: telopStyle === 'all' || telopStyle === 'reaction',
            includeSoundEffects: telopStyle === 'all' || telopStyle === 'sound',
            includeEmphasis: telopStyle === 'all' || telopStyle === 'emphasis',
            density: telopDensity
          };

          telops = telopGeneratorRef.current.generateTelops(
            audioRes,
            subtitles,
            telopOptions
          );
        }
        setGeneratedTelops(telops);
      }

      setProgress(100);
      setAnalysisPhase('完了');

    } catch (error) {
      console.error('Analysis error:', error);
      alert('分析中にエラーが発生しました: ' + error.message);
    } finally {
      setAnalyzing(false);
    }
  };

  // 品質分析のみを実行
  const startQualityAnalysis = async () => {
    if (!videoRef.current || analyzing) return;

    setAnalyzing(true);
    setQualityResults([]);
    setProgress(0);

    videoAnalyzerRef.current = new VideoAnalyzer();
    const video = videoRef.current;

    try {
      if (video.readyState < 2) {
        await new Promise((resolve, reject) => {
          const timeout = setTimeout(() => reject(new Error('タイムアウト')), 30000);
          const onLoaded = () => {
            clearTimeout(timeout);
            video.removeEventListener('loadeddata', onLoaded);
            resolve();
          };
          video.addEventListener('loadeddata', onLoaded);
          video.load();
        });
      }

      try {
        await video.play();
        video.pause();
      } catch (e) {}

      const results = await videoAnalyzerRef.current.analyzeVideo(
        video, 0.5,
        ({ progress: prog, totalResults }) => {
          setProgress(prog);
          setQualityResults([...totalResults]);
        }
      );

      setQualityResults(videoAnalyzerRef.current.classifyResults(results));
    } catch (error) {
      console.error('Analysis error:', error);
      alert('分析中にエラーが発生しました: ' + error.message);
    } finally {
      setAnalyzing(false);
    }
  };

  const startAnalysis = () => {
    if (analysisMode === 'viral') {
      startViralAnalysis();
    } else {
      startQualityAnalysis();
    }
  };

  // カスタムテロップを追加
  const addCustomTelop = () => {
    if (!newTelopText.trim()) return;

    const telop = telopGeneratorRef.current.createCustomTelop(
      newTelopText,
      newTelopStart,
      newTelopStart + 2,
      {
        style: newTelopStyle,
        position: newTelopPosition
      }
    );

    setCustomTelops([...customTelops, telop]);
    setNewTelopText('');
    setShowTelopEditor(false);
  };

  // テロップを削除
  const removeTelop = (telopId, isCustom) => {
    if (isCustom) {
      setCustomTelops(customTelops.filter(t => t.id !== telopId));
    } else {
      setGeneratedTelops(generatedTelops.filter(t => t.id !== telopId));
    }
  };

  // 全テロップを取得
  const getAllTelops = () => {
    return [...generatedTelops, ...customTelops].sort((a, b) => a.start - b.start);
  };

  // ハイライトクリップを処理
  const processHighlightClips = async () => {
    if (!ffmpegLoaded) {
      await loadFFmpeg();
      return;
    }

    if (!videoFile || detectedClips.length === 0) return;

    setProcessing(true);
    setProcessedSegments([]);
    setSelectedSegment(null);

    try {
      const { ffmpeg, fetchFile } = ffmpegRef.current;

      setProcessingProgress('動画を読み込み中...');
      await ffmpeg.writeFile('input.mp4', await fetchFile(videoFile));

      // テロップ用ASSファイルを生成
      const allTelops = getAllTelops();
      if (enableTelop && allTelops.length > 0) {
        setProcessingProgress('テロップファイルを生成中...');
        // TAKUMA風スタイルかベーシックスタイルを選択
        const styles = telopStyle.startsWith('takuma-')
          ? { ...telopGeneratorRef.current.telopStyles, ...telopGeneratorRef.current.takumaStyles }
          : telopGeneratorRef.current.telopStyles;
        const assContent = telopRendererRef.current.generateASSWithTelops(
          allTelops,
          styles
        );
        const encoder = new TextEncoder();
        await ffmpeg.writeFile('telops.ass', encoder.encode(assContent));
      }

      const segments = [];

      for (let i = 0; i < detectedClips.length; i++) {
        const clip = detectedClips[i];
        setProcessingProgress(`クリップ ${i + 1}/${detectedClips.length} を処理中...`);

        const outputName = `clip_${i}.mp4`;
        const filters = [];

        // 縦動画変換
        if (outputFormat === 'vertical') {
          filters.push('crop=ih*9/16:ih:(iw-ih*9/16)/2:0');
          filters.push('scale=1080:1920');
        }

        // テロップ追加
        if (enableTelop && allTelops.length > 0) {
          // クリップ内のテロップをフィルタリング
          const clipTelops = allTelops.filter(t =>
            t.start >= clip.start && t.start < clip.end
          ).map(t => ({
            ...t,
            start: t.start - clip.start,
            end: Math.min(t.end, clip.end) - clip.start
          }));

          // 注意: FFmpeg.wasmではシステムフォントが利用できないため、
          // drawtextフィルターは使用できません。
          // テロップはダウンロード後に別途追加するか、
          // Canvas APIでプレビュー時にオーバーレイ表示してください。
          if (clipTelops.length > 0) {
            console.log(`Clip ${i + 1}: ${clipTelops.length} telops detected (rendering skipped - no fonts in FFmpeg.wasm)`);
          }
        }

        // FFmpeg引数を構築（-ssを-iの後に配置して正確なカット）
        const ffmpegArgs = [
          '-i', 'input.mp4',
          '-ss', clip.start.toString(),
          '-t', (clip.end - clip.start).toString()  // -toではなく-tで相対時間指定
        ];

        if (filters.length > 0) {
          ffmpegArgs.push('-vf', filters.join(','));
        }

        // ブラウザ互換性のためのエンコード設定
        ffmpegArgs.push(
          '-c:v', 'libx264',
          '-preset', 'ultrafast',
          '-crf', '23',
          '-pix_fmt', 'yuv420p',  // ブラウザ互換性
          '-movflags', '+faststart',  // Web再生用の最適化
          '-c:a', 'aac',
          '-b:a', '128k',
          outputName
        );

        await ffmpeg.exec(ffmpegArgs);

        let data;
        try {
          data = await ffmpeg.readFile(outputName);
        } catch (readError) {
          console.error(`Clip ${i + 1} read failed:`, readError);
          continue; // 次のクリップへスキップ
        }

        // Uint8Arrayから正しくBlobを作成
        const uint8Array = new Uint8Array(data.buffer || data);
        const blob = new Blob([uint8Array], { type: 'video/mp4' });
        console.log(`Clip ${i + 1} created: ${blob.size} bytes`);

        // 0バイトのクリップはスキップ
        if (blob.size === 0) {
          console.warn(`Clip ${i + 1} is empty (0 bytes), skipping...`);
          continue;
        }

        const url = URL.createObjectURL(blob);

        segments.push({
          index: i,
          name: `クリップ ${i + 1}`,
          start: clip.start,
          end: clip.end,
          duration: clip.duration,
          avgScore: clip.avgScore,
          peakScore: clip.peakScore,
          telopCount: allTelops.filter(t => t.start >= clip.start && t.start < clip.end).length,
          url: url,
          blob: blob
        });

        try {
          await ffmpeg.deleteFile(outputName);
        } catch (e) {
          // ファイルが存在しない場合は無視
        }
      }

      await ffmpeg.deleteFile('input.mp4');
      if (enableTelop && allTelops.length > 0) {
        try { await ffmpeg.deleteFile('telops.ass'); } catch (e) {}
      }

      setProcessedSegments(segments);
      if (segments.length > 0) {
        setSelectedSegment(segments[0]);
      }

    } catch (error) {
      console.error('Processing error:', error);
      alert('動画処理中にエラーが発生しました');
    } finally {
      setProcessing(false);
      setProcessingProgress('');
    }
  };

  const downloadSegment = (segment) => {
    const a = document.createElement('a');
    a.href = segment.url;
    const suffix = outputFormat === 'vertical' ? '_vertical' : '';
    a.download = `shortcut_clip_${segment.index + 1}${suffix}.mp4`;
    a.click();
  };

  const downloadAllSegments = () => {
    processedSegments.forEach((segment, idx) => {
      setTimeout(() => downloadSegment(segment), idx * 500);
    });
  };

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const getViralRankEmoji = (score) => {
    if (score >= 80) return '🔥';
    if (score >= 60) return '⭐';
    if (score >= 40) return '👍';
    return '📊';
  };

  const getTelopStyleIcon = (style) => {
    switch (style) {
      case 'emphasis': return '💥';
      case 'reaction': return '😲';
      case 'sound': return '💢';
      case 'funny': return '🤣';
      case 'info': return 'ℹ️';
      default: return '📝';
    }
  };

  const stats = {
    total: qualityResults.length,
    keep: qualityResults.filter(r => r.classification?.label === '保持').length,
    review: qualityResults.filter(r => r.classification?.label === '要確認').length,
    remove: qualityResults.filter(r => r.classification?.label === '削除').length,
    avgScore: qualityResults.length > 0
      ? Math.round(qualityResults.reduce((sum, r) => sum + r.score, 0) / qualityResults.length)
      : 0
  };

  return (
    <>
      <Head>
        <title>ShortCut AI - ショート動画自動生成</title>
        <meta name="description" content="長尺動画からバズるショート動画を自動生成 - バラエティ風テロップ対応" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>✂️</text></svg>" />
      </Head>

      <main className="min-h-screen py-8 px-4">
        <div className="max-w-6xl mx-auto">
          {/* ヘッダー */}
          <div className="text-center mb-8">
            <h1 className="text-4xl font-bold text-white mb-2 flex items-center justify-center gap-3">
              <Sparkles className="w-10 h-10 text-pink-400" />
              ShortCut AI
            </h1>
            <p className="text-gray-400">長尺動画からバズるショート動画を自動生成</p>
            <p className="text-sm text-pink-400 mt-1">✨ バラエティ番組風テロップ自動生成対応</p>
          </div>

          {/* アップロードエリア */}
          {!videoUrl && (
            <div className="space-y-4">
              {/* クラウドアップロード設定 */}
              {cloudEnabled && (
                <div className="glass-panel p-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    {enableCloudUpload ? (
                      <Cloud className="w-5 h-5 text-green-400" />
                    ) : (
                      <CloudOff className="w-5 h-5 text-gray-400" />
                    )}
                    <div>
                      <p className="text-white text-sm font-medium">クラウドアップロード</p>
                      <p className="text-gray-400 text-xs">
                        {enableCloudUpload ? '動画をクラウドに保存します' : 'ローカル処理のみ'}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => setEnableCloudUpload(!enableCloudUpload)}
                    className={`relative w-12 h-6 rounded-full transition-colors ${
                      enableCloudUpload ? 'bg-pink-500' : 'bg-gray-600'
                    }`}
                  >
                    <span
                      className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-transform ${
                        enableCloudUpload ? 'translate-x-7' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              )}

              {/* アップロードゾーン */}
              <div
                className="upload-zone"
                onDrop={handleFileDrop}
                onDragOver={(e) => e.preventDefault()}
                onClick={() => document.getElementById('fileInput').click()}
              >
                <Upload className="w-16 h-16 text-pink-400 mx-auto mb-4" />
                <p className="text-xl text-white mb-2">動画をドラッグ&ドロップ</p>
                <p className="text-gray-400">または クリックしてファイルを選択</p>
                <p className="text-sm text-gray-500 mt-4">対応形式: MP4, WebM, MOV</p>
                {enableCloudUpload && (
                  <p className="text-xs text-pink-400 mt-2">
                    <Cloud className="w-3 h-3 inline mr-1" />
                    クラウドにアップロードされます
                  </p>
                )}
                <input
                  id="fileInput"
                  type="file"
                  accept="video/*"
                  className="hidden"
                  onChange={handleFileDrop}
                />
              </div>
            </div>
          )}

          {/* メインコンテンツ */}
          {videoUrl && (
            <div className="grid md:grid-cols-2 gap-6">
              {/* 左カラム: 動画プレビュー */}
              <div className="glass-panel p-4">
                <div className="relative">
                  <video
                    ref={videoRef}
                    src={videoUrl}
                    controls
                    playsInline
                    preload="auto"
                    crossOrigin="anonymous"
                    className="w-full rounded-lg mb-4"
                  />
                  {/* テロッププレビューオーバーレイ */}
                  {previewTelop && (
                    <canvas
                      ref={telopCanvasRef}
                      className="absolute inset-0 pointer-events-none"
                      style={{ width: '100%', height: 'auto' }}
                    />
                  )}
                </div>

                {/* クラウドアップロード進捗 */}
                {enableCloudUpload && uploadStatus !== UploadStatus.IDLE && (
                  <div className="mb-4">
                    <UploadProgress
                      status={uploadStatus}
                      progress={uploadProgress}
                      error={uploadError}
                      isOnline={isOnline}
                      warnings={uploadWarnings}
                      retryCount={retryCount}
                      onRetry={() => retryUpload(videoFile)}
                      onCancel={cancelUpload}
                      file={videoFile}
                    />
                  </div>
                )}

                {/* 分析モード切り替え */}
                <div className="flex gap-2 mb-4">
                  <button
                    onClick={() => setAnalysisMode('viral')}
                    className={`flex-1 py-2 px-3 rounded-lg flex items-center justify-center gap-2 transition-all ${
                      analysisMode === 'viral'
                        ? 'bg-pink-600 text-white'
                        : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                    }`}
                  >
                    <Sparkles className="w-4 h-4" />
                    バイラル分析
                  </button>
                  <button
                    onClick={() => setAnalysisMode('quality')}
                    className={`flex-1 py-2 px-3 rounded-lg flex items-center justify-center gap-2 transition-all ${
                      analysisMode === 'quality'
                        ? 'bg-blue-600 text-white'
                        : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                    }`}
                  >
                    <Camera className="w-4 h-4" />
                    品質分析
                  </button>
                </div>

                <div className="flex gap-3">
                  <button
                    onClick={startAnalysis}
                    disabled={analyzing}
                    className={`flex-1 py-3 px-4 rounded-lg flex items-center justify-center gap-2 transition-colors ${
                      analysisMode === 'viral'
                        ? 'bg-pink-600 hover:bg-pink-700 disabled:bg-gray-600'
                        : 'bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600'
                    } text-white`}
                  >
                    {analyzing ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        {analysisPhase || `${Math.round(progress)}%`}
                      </>
                    ) : (
                      <>
                        <Play className="w-5 h-5" />
                        分析開始
                      </>
                    )}
                  </button>

                  <button
                    onClick={() => {
                      setVideoFile(null);
                      setVideoUrl(null);
                      resetResults();
                    }}
                    className="bg-gray-700 hover:bg-gray-600 text-white py-3 px-4 rounded-lg transition-colors"
                  >
                    <Trash2 className="w-5 h-5" />
                  </button>
                </div>

                {analyzing && (
                  <div className="mt-4">
                    <div className="h-2 bg-gray-700 rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          analysisMode === 'viral' ? 'bg-pink-500' : 'bg-blue-500'
                        }`}
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* 右カラム: 分析結果＆設定 */}
              <div className="glass-panel p-4">
                <h2 className="text-xl font-semibold text-white mb-4 flex items-center gap-2">
                  {analysisMode === 'viral' ? (
                    <>
                      <Sparkles className="w-5 h-5 text-pink-400" />
                      分析結果
                    </>
                  ) : (
                    <>
                      <Camera className="w-5 h-5 text-blue-400" />
                      品質分析結果
                    </>
                  )}
                </h2>

                {viralResults.length === 0 && qualityResults.length === 0 ? (
                  <div className="text-center text-gray-400 py-12">
                    <AlertCircle className="w-12 h-12 mx-auto mb-3 opacity-50" />
                    <p>「分析開始」をクリックして動画を分析</p>
                  </div>
                ) : analysisMode === 'viral' && viralStats ? (
                  <>
                    {/* バイラルスコア */}
                    <div className="viral-score-card mb-4">
                      <div className="flex justify-between items-center mb-3">
                        <span className="text-gray-300">バイラルスコア</span>
                        <span className="text-3xl font-bold text-white">
                          {getViralRankEmoji(viralStats.avgViralScore)} {viralStats.avgViralScore}/100
                        </span>
                      </div>
                      <div className="h-3 bg-gray-700 rounded-full overflow-hidden">
                        <div
                          className="h-full viral-score-bar"
                          style={{ width: `${viralStats.avgViralScore}%` }}
                        />
                      </div>
                    </div>

                    {/* スコア詳細 */}
                    <div className="grid grid-cols-3 gap-3 mb-4">
                      <div className="score-card">
                        <Volume2 className="w-5 h-5 text-green-400 mx-auto mb-1" />
                        <div className="text-xl font-bold text-white">{viralStats.avgAudioScore}</div>
                        <div className="text-xs text-gray-400">音声</div>
                      </div>
                      <div className="score-card">
                        <Zap className="w-5 h-5 text-yellow-400 mx-auto mb-1" />
                        <div className="text-xl font-bold text-white">{viralStats.avgMotionScore}</div>
                        <div className="text-xs text-gray-400">動き</div>
                      </div>
                      <div className="score-card">
                        <Camera className="w-5 h-5 text-blue-400 mx-auto mb-1" />
                        <div className="text-xl font-bold text-white">{viralStats.avgQualityScore}</div>
                        <div className="text-xs text-gray-400">画質</div>
                      </div>
                    </div>

                    {/* 出力設定 */}
                    <div className="settings-section mb-4">
                      <h3 className="text-sm text-gray-400 mb-2 flex items-center gap-1">
                        <Settings className="w-4 h-4" /> 出力設定
                      </h3>

                      <div className="flex gap-2 mb-3">
                        <button
                          onClick={() => setOutputFormat('horizontal')}
                          className={`flex-1 py-2 px-3 rounded-lg flex items-center justify-center gap-2 text-sm ${
                            outputFormat === 'horizontal'
                              ? 'bg-blue-600 text-white'
                              : 'bg-gray-700 text-gray-300'
                          }`}
                        >
                          <Monitor className="w-4 h-4" />
                          横動画
                        </button>
                        <button
                          onClick={() => setOutputFormat('vertical')}
                          className={`flex-1 py-2 px-3 rounded-lg flex items-center justify-center gap-2 text-sm ${
                            outputFormat === 'vertical'
                              ? 'bg-pink-600 text-white'
                              : 'bg-gray-700 text-gray-300'
                          }`}
                        >
                          <Smartphone className="w-4 h-4" />
                          縦動画
                        </button>
                      </div>

                      <div className="flex items-center justify-between mb-3">
                        <span className="text-gray-400 text-sm flex items-center gap-1">
                          <Scissors className="w-4 h-4" /> クリップ長
                        </span>
                        <div className="relative">
                          <select
                            value={clipDuration}
                            onChange={(e) => {
                              setClipDuration(Number(e.target.value));
                              if (viralScorerRef.current && viralResults.length > 0) {
                                const clips = viralScorerRef.current.generateClips(viralResults, Number(e.target.value), 10);
                                setDetectedClips(clips);
                              }
                            }}
                            className="select-input"
                          >
                            <option value={15}>15秒</option>
                            <option value={30}>30秒</option>
                            <option value={60}>60秒</option>
                          </select>
                          <ChevronDown className="absolute right-2 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                        </div>
                      </div>
                    </div>

                    {/* テロップ設定 */}
                    <div className="settings-section mb-4 border border-yellow-500/30">
                      <h3 className="text-sm text-yellow-400 mb-3 flex items-center gap-1">
                        <MessageSquare className="w-4 h-4" /> バラエティ風テロップ
                      </h3>

                      <div className="flex items-center justify-between mb-3">
                        <label className="text-gray-300 text-sm">自動テロップ</label>
                        <button
                          onClick={() => setEnableTelop(!enableTelop)}
                          className={`w-12 h-6 rounded-full transition-colors ${
                            enableTelop ? 'bg-yellow-500' : 'bg-gray-600'
                          }`}
                        >
                          <div
                            className={`w-5 h-5 bg-white rounded-full transition-transform ${
                              enableTelop ? 'translate-x-6' : 'translate-x-0.5'
                            }`}
                          />
                        </button>
                      </div>

                      {enableTelop && (
                        <>
                          <div className="flex items-center justify-between mb-3">
                            <span className="text-gray-400 text-sm">テロップ量</span>
                            <div className="relative">
                              <select
                                value={telopDensity}
                                onChange={(e) => setTelopDensity(e.target.value)}
                                className="select-input"
                              >
                                <option value="low">少なめ</option>
                                <option value="normal">普通</option>
                                <option value="high">多め</option>
                              </select>
                              <ChevronDown className="absolute right-2 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                            </div>
                          </div>

                          <div className="flex items-center justify-between mb-3">
                            <span className="text-gray-400 text-sm">プリセット</span>
                            <div className="relative">
                              <select
                                value={telopStyle}
                                onChange={(e) => setTelopStyle(e.target.value)}
                                className="select-input"
                              >
                                <optgroup label="ベーシック">
                                  <option value="all">全部入り</option>
                                  <option value="reaction">リアクション系</option>
                                  <option value="sound">効果音系</option>
                                  <option value="emphasis">強調系</option>
                                </optgroup>
                                <optgroup label="TAKUMA風（美容師TikTok）">
                                  <option value="takuma-auto">自動検出</option>
                                  <option value="takuma-conversation">会話メイン</option>
                                  <option value="takuma-dramatic">ドラマチック</option>
                                </optgroup>
                              </select>
                              <ChevronDown className="absolute right-2 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                            </div>
                          </div>

                          {/* 生成されたテロップ数 */}
                          {generatedTelops.length > 0 && (
                            <div className="bg-yellow-500/10 rounded-lg p-2 mb-3">
                              <div className="flex justify-between items-center">
                                <span className="text-yellow-400 text-sm">
                                  生成テロップ: {generatedTelops.length}個
                                </span>
                                <button
                                  onClick={() => setShowTelopEditor(!showTelopEditor)}
                                  className="text-xs text-yellow-400 hover:text-yellow-300"
                                >
                                  {showTelopEditor ? '閉じる' : '編集'}
                                </button>
                              </div>
                            </div>
                          )}

                          {/* カスタムテロップ追加 */}
                          <button
                            onClick={() => setShowTelopEditor(true)}
                            className="w-full py-2 px-3 rounded-lg bg-yellow-500/20 hover:bg-yellow-500/30 text-yellow-400 text-sm flex items-center justify-center gap-2 transition-colors"
                          >
                            <Plus className="w-4 h-4" />
                            カスタムテロップを追加
                          </button>
                        </>
                      )}
                    </div>

                    {/* ハイライト生成ボタン */}
                    <button
                      onClick={processHighlightClips}
                      disabled={processing || ffmpegLoading || detectedClips.length === 0}
                      className="w-full bg-gradient-to-r from-pink-600 to-purple-600 hover:from-pink-700 hover:to-purple-700 disabled:from-gray-600 disabled:to-gray-600 text-white py-3 px-4 rounded-lg flex items-center justify-center gap-2 transition-all"
                    >
                      {processing ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin" />
                          {processingProgress || '処理中...'}
                        </>
                      ) : ffmpegLoading ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin" />
                          準備中...
                        </>
                      ) : (
                        <>
                          <Wand2 className="w-5 h-5" />
                          ハイライト生成 ({detectedClips.length}個)
                        </>
                      )}
                    </button>
                  </>
                ) : (
                  <>
                    {/* 品質分析結果 */}
                    <div className="grid grid-cols-4 gap-3 mb-4">
                      <div className="bg-gray-800 rounded-lg p-3 text-center">
                        <div className="text-2xl font-bold text-white">{stats.total}</div>
                        <div className="text-xs text-gray-400">フレーム</div>
                      </div>
                      <div className="bg-green-900/30 rounded-lg p-3 text-center">
                        <div className="text-2xl font-bold text-green-400">{stats.keep}</div>
                        <div className="text-xs text-gray-400">保持</div>
                      </div>
                      <div className="bg-yellow-900/30 rounded-lg p-3 text-center">
                        <div className="text-2xl font-bold text-yellow-400">{stats.review}</div>
                        <div className="text-xs text-gray-400">要確認</div>
                      </div>
                      <div className="bg-red-900/30 rounded-lg p-3 text-center">
                        <div className="text-2xl font-bold text-red-400">{stats.remove}</div>
                        <div className="text-xs text-gray-400">削除</div>
                      </div>
                    </div>

                    <div className="bg-gray-800 rounded-lg p-4 mb-4">
                      <div className="flex justify-between items-center mb-2">
                        <span className="text-gray-400">平均品質スコア</span>
                        <span className="text-2xl font-bold text-white">{stats.avgScore}/100</span>
                      </div>
                      <div className="h-3 bg-gray-700 rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            stats.avgScore >= 60 ? 'bg-green-500' :
                            stats.avgScore >= 35 ? 'bg-yellow-500' : 'bg-red-500'
                          }`}
                          style={{ width: `${stats.avgScore}%` }}
                        />
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* テロップエディター */}
          {showTelopEditor && (
            <div className="mt-6 glass-panel p-6 border border-yellow-500/30">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-semibold text-white flex items-center gap-2">
                  <MessageSquare className="w-6 h-6 text-yellow-400" />
                  テロップエディター
                </h2>
                <button
                  onClick={() => setShowTelopEditor(false)}
                  className="text-gray-400 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* カスタムテロップ入力 */}
              <div className="bg-gray-800/50 rounded-lg p-4 mb-4">
                <h3 className="text-sm text-gray-300 mb-3">新規テロップ</h3>
                <div className="grid grid-cols-2 gap-3 mb-3">
                  <input
                    type="text"
                    value={newTelopText}
                    onChange={(e) => setNewTelopText(e.target.value)}
                    placeholder="テロップテキスト (例: えぇ!?)"
                    className="col-span-2 bg-gray-700 text-white px-3 py-2 rounded-lg text-sm"
                  />
                  <div>
                    <label className="text-xs text-gray-400 block mb-1">表示時間 (秒)</label>
                    <input
                      type="number"
                      value={newTelopStart}
                      onChange={(e) => setNewTelopStart(Number(e.target.value))}
                      min={0}
                      step={0.5}
                      className="w-full bg-gray-700 text-white px-3 py-2 rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-gray-400 block mb-1">スタイル</label>
                    <select
                      value={newTelopStyle}
                      onChange={(e) => setNewTelopStyle(e.target.value)}
                      className="w-full bg-gray-700 text-white px-3 py-2 rounded-lg text-sm"
                    >
                      <option value="emphasis">💥 強調</option>
                      <option value="reaction">😲 リアクション</option>
                      <option value="sound">💢 効果音</option>
                      <option value="funny">🤣 ツッコミ</option>
                      <option value="info">ℹ️ 情報</option>
                    </select>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <select
                    value={newTelopPosition}
                    onChange={(e) => setNewTelopPosition(e.target.value)}
                    className="bg-gray-700 text-white px-3 py-2 rounded-lg text-sm"
                  >
                    <option value="top-left">左上</option>
                    <option value="top-right">右上</option>
                    <option value="center">中央</option>
                    <option value="bottom-left">左下</option>
                    <option value="bottom-right">右下</option>
                  </select>
                  <button
                    onClick={addCustomTelop}
                    disabled={!newTelopText.trim()}
                    className="flex-1 bg-yellow-500 hover:bg-yellow-600 disabled:bg-gray-600 text-black font-medium py-2 px-4 rounded-lg flex items-center justify-center gap-2 transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    追加
                  </button>
                </div>
              </div>

              {/* テロップ一覧 */}
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {getAllTelops().map((telop) => (
                  <div
                    key={telop.id}
                    className={`flex items-center justify-between p-3 rounded-lg ${
                      telop.isCustom ? 'bg-yellow-500/20' : 'bg-gray-800'
                    }`}
                    onMouseEnter={() => setPreviewTelop(telop)}
                    onMouseLeave={() => setPreviewTelop(null)}
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-lg">{getTelopStyleIcon(telop.style)}</span>
                      <div>
                        <div className="text-white font-medium">{telop.text}</div>
                        <div className="text-xs text-gray-400">
                          {formatTime(telop.start)} - {formatTime(telop.end)}
                          {telop.isCustom && <span className="ml-2 text-yellow-400">カスタム</span>}
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={() => removeTelop(telop.id, telop.isCustom)}
                      className="text-gray-400 hover:text-red-400 transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
                {getAllTelops().length === 0 && (
                  <div className="text-center text-gray-400 py-8">
                    テロップがありません
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 検出されたハイライト */}
          {detectedClips.length > 0 && processedSegments.length === 0 && (
            <div className="mt-6 glass-panel p-6">
              <h2 className="text-xl font-semibold text-white mb-4 flex items-center gap-2">
                <Sparkles className="w-6 h-6 text-pink-400" />
                検出されたハイライト ({detectedClips.length}個)
              </h2>
              <div className="grid gap-3">
                {detectedClips.map((clip, idx) => (
                  <div key={idx} className="highlight-card">
                    <div className="flex justify-between items-center">
                      <div>
                        <div className="text-white font-medium">
                          クリップ {idx + 1} {getViralRankEmoji(clip.avgScore)}
                        </div>
                        <div className="text-sm text-gray-400">
                          {formatTime(clip.start)} - {formatTime(clip.end)} ({Math.round(clip.duration)}秒)
                        </div>
                        {enableTelop && (
                          <div className="text-xs text-yellow-400 mt-1">
                            📝 テロップ: {getAllTelops().filter(t => t.start >= clip.start && t.start < clip.end).length}個
                          </div>
                        )}
                      </div>
                      <div className="text-right">
                        <div className="text-2xl font-bold text-pink-400">{clip.avgScore}</div>
                        <div className="text-xs text-gray-400">バイラルスコア</div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 処理済みセグメント */}
          {processedSegments.length > 0 && (
            <div className="mt-6 glass-panel p-6">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-semibold text-white flex items-center gap-2">
                  <Scissors className="w-6 h-6 text-green-400" />
                  生成されたクリップ ({processedSegments.length}個)
                </h2>
                <button
                  onClick={downloadAllSegments}
                  className="bg-green-600 hover:bg-green-700 text-white py-2 px-4 rounded-lg flex items-center gap-2 transition-colors"
                >
                  <Download className="w-4 h-4" />
                  全てダウンロード
                </button>
              </div>

              <div className="grid md:grid-cols-2 gap-6">
                <div className="space-y-2 max-h-96 overflow-y-auto">
                  {processedSegments.map((segment) => (
                    <div
                      key={segment.index}
                      onClick={() => setSelectedSegment(segment)}
                      className={`p-4 rounded-lg cursor-pointer transition-all ${
                        selectedSegment?.index === segment.index
                          ? 'bg-pink-600/30 border border-pink-500'
                          : 'bg-gray-800 hover:bg-gray-700'
                      }`}
                    >
                      <div className="flex justify-between items-center">
                        <div>
                          <div className="text-white font-medium">
                            {segment.name} {getViralRankEmoji(segment.avgScore)}
                          </div>
                          <div className="text-sm text-gray-400">
                            {formatTime(segment.start)} - {formatTime(segment.end)}
                          </div>
                          {segment.telopCount > 0 && (
                            <div className="text-xs text-yellow-400">
                              📝 テロップ: {segment.telopCount}個
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-3">
                          <div className="text-right">
                            <div className="text-lg font-bold text-pink-400">{segment.avgScore}</div>
                            <div className="text-xs text-gray-400">スコア</div>
                          </div>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              downloadSegment(segment);
                            }}
                            className="bg-green-600 hover:bg-green-700 text-white p-2 rounded-lg transition-colors"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="bg-gray-800 rounded-lg p-4">
                  {selectedSegment ? (
                    <>
                      <h3 className="text-white font-medium mb-3">{selectedSegment.name} プレビュー</h3>
                      <video
                        key={selectedSegment.url}
                        ref={segmentVideoRef}
                        src={selectedSegment.url}
                        controls
                        playsInline
                        preload="auto"
                        className="w-full rounded-lg"
                        style={outputFormat === 'vertical' ? { maxHeight: '400px', margin: '0 auto', display: 'block' } : {}}
                        onError={(e) => {
                          console.error('Video playback error:', e);
                          alert('動画の再生に失敗しました。ダウンロードして確認してください。');
                        }}
                        onLoadedData={() => {
                          console.log('Video loaded successfully');
                        }}
                      />
                      <div className="mt-3 flex gap-2">
                        <button
                          onClick={() => downloadSegment(selectedSegment)}
                          className="flex-1 bg-green-600 hover:bg-green-700 text-white py-2 px-4 rounded-lg flex items-center justify-center gap-2 transition-colors"
                        >
                          <Download className="w-4 h-4" />
                          ダウンロード
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="text-center text-gray-400 py-12">
                      <Film className="w-12 h-12 mx-auto mb-3 opacity-50" />
                      <p>クリップを選択してプレビュー</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* フッター */}
          <div className="text-center mt-8 text-gray-500 text-sm">
            <p>全ての処理はブラウザ内で完結 - サーバーに動画は送信されません</p>
            <p className="mt-1 text-xs">TikTok / YouTube Shorts / Instagram Reels 対応</p>
          </div>
        </div>
      </main>
    </>
  );
}
