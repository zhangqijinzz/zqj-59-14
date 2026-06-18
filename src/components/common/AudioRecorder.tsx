import { useState, useRef, useEffect } from "react";
import { Mic, Square, Trash2, AlertCircle, Play, Pause, Volume2 } from "lucide-react";

export interface AudioRecordResult {
  audioUrl: string;
  duration: number;
}

interface AudioRecorderProps {
  onRecordingComplete: (result: AudioRecordResult) => void;
  onRecordingCleared?: () => void;
  disabled?: boolean;
  maxDuration?: number;
  showSendButton?: boolean;
  sendButtonText?: string;
  hintText?: string;
}

const MAX_DURATION_DEFAULT = 180;

export default function AudioRecorder({
  onRecordingComplete,
  onRecordingCleared,
  disabled,
  maxDuration = MAX_DURATION_DEFAULT,
  showSendButton = false,
  sendButtonText = "使用这段录音",
  hintText = "点击麦克风，录下爷爷奶奶唱的童谣",
}: AudioRecorderProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [recorded, setRecorded] = useState(false);
  const [duration, setDuration] = useState(0);
  const [permissionState, setPermissionState] = useState<"prompt" | "granted" | "denied">("prompt");
  const [showPermissionGuide, setShowPermissionGuide] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingResult, setPendingResult] = useState<AudioRecordResult | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackTime, setPlaybackTime] = useState(0);

  const timerRef = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordedUrlRef = useRef<string | null>(null);
  const durationRef = useRef<number>(0);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (recordedUrlRef.current) URL.revokeObjectURL(recordedUrlRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  useEffect(() => {
    if (isRecording && duration >= maxDuration) {
      stopRecording();
    }
  }, [duration, isRecording, maxDuration]);

  useEffect(() => {
    const audio = audioPlayerRef.current;
    if (!audio) return;

    const handleTimeUpdate = () => setPlaybackTime(audio.currentTime);
    const handleEnded = () => {
      setIsPlaying(false);
      setPlaybackTime(0);
    };
    const handlePlay = () => setIsPlaying(true);
    const handlePause = () => setIsPlaying(false);

    audio.addEventListener("timeupdate", handleTimeUpdate);
    audio.addEventListener("ended", handleEnded);
    audio.addEventListener("play", handlePlay);
    audio.addEventListener("pause", handlePause);

    return () => {
      audio.removeEventListener("timeupdate", handleTimeUpdate);
      audio.removeEventListener("ended", handleEnded);
      audio.removeEventListener("play", handlePlay);
      audio.removeEventListener("pause", handlePause);
      audio.pause();
    };
  }, [recordedUrlRef.current]);

  const togglePlay = () => {
    const audio = audioPlayerRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
    } else {
      audio.play().catch(() => setIsPlaying(false));
    }
  };

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const startRecording = async () => {
    if (disabled || isRecording) return;
    setError(null);

    if (recorded && recordedUrlRef.current) {
      URL.revokeObjectURL(recordedUrlRef.current);
      recordedUrlRef.current = null;
    }
    setRecorded(false);
    setPendingResult(null);
    onRecordingCleared?.();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setPermissionState("granted");

      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: "audio/webm" });
        const audioUrl = URL.createObjectURL(audioBlob);
        recordedUrlRef.current = audioUrl;
        const finalDuration = durationRef.current;

        const reader = new FileReader();
        reader.onloadend = () => {
          const base64Url = reader.result as string;
          const result = {
            audioUrl: base64Url,
            duration: finalDuration,
          };
          if (showSendButton) {
            setPendingResult(result);
          } else {
            onRecordingComplete(result);
          }
        };
        reader.readAsDataURL(audioBlob);

        stream.getTracks().forEach((track) => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
      setDuration(0);
      durationRef.current = 0;

      timerRef.current = window.setInterval(() => {
        setDuration((d) => {
          const newDuration = d + 1;
          durationRef.current = newDuration;
          return newDuration;
        });
      }, 1000);
    } catch (err: any) {
      if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
        setPermissionState("denied");
        setShowPermissionGuide(true);
      } else {
        setError("录音功能不可用，请检查设备是否支持麦克风录音");
      }
    }
  };

  const stopRecording = () => {
    if (!isRecording) return;

    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }

    setIsRecording(false);
    setRecorded(true);
  };

  const clearRecording = () => {
    if (isRecording) return;

    const audio = audioPlayerRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }

    if (recordedUrlRef.current) {
      URL.revokeObjectURL(recordedUrlRef.current);
      recordedUrlRef.current = null;
    }
    setRecorded(false);
    setDuration(0);
    setPendingResult(null);
    setIsPlaying(false);
    setPlaybackTime(0);
    onRecordingCleared?.();
  };

  if (showPermissionGuide) {
    return (
      <div className="flex flex-col items-center gap-4 p-4 bg-orange-50 rounded-2xl border-2 border-orange-200">
        <div className="w-16 h-16 bg-orange-100 rounded-full flex items-center justify-center">
          <AlertCircle size={32} className="text-orange-500" />
        </div>
        <div className="text-center">
          <p className="font-medium text-gray-800 mb-1">需要麦克风权限</p>
          <p className="text-sm text-gray-500 mb-3">
            请在浏览器设置中允许访问麦克风，这样才能录下童谣哦～
          </p>
          <ol className="text-xs text-gray-500 text-left space-y-1 bg-white p-3 rounded-xl">
            <li>1. 点击浏览器地址栏左侧的锁图标 🔒</li>
            <li>2. 找到「麦克风」选项</li>
            <li>3. 选择「允许」</li>
            <li>4. 刷新页面后重试</li>
          </ol>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setShowPermissionGuide(false)}
            className="px-4 py-2 bg-gray-100 text-gray-600 rounded-full text-sm font-medium hover:bg-gray-200 transition-colors"
          >
            知道了
          </button>
          <button
            onClick={startRecording}
            className="px-4 py-2 bg-warm-500 text-white rounded-full text-sm font-medium hover:bg-warm-600 transition-colors"
          >
            重新尝试
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-4">
      {error && (
        <div className="w-full p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-600 text-center">
          {error}
        </div>
      )}

      <div className="relative">
        <button
          onClick={isRecording ? stopRecording : startRecording}
          disabled={disabled}
          className={`w-24 h-24 rounded-full flex items-center justify-center transition-all btn-bounce ${
            isRecording
              ? "bg-red-500 text-white shadow-lg shadow-red-300 animate-pulse"
              : recorded
              ? "bg-field-500 text-white shadow-field"
              : "bg-warm-500 text-white shadow-warm"
          } ${disabled ? "opacity-50 cursor-not-allowed" : ""}`}
        >
          {isRecording ? (
            <Square size={36} fill="white" />
          ) : (
            <Mic size={36} />
          )}
        </button>

        {isRecording && (
          <div className="absolute -top-2 -right-2 w-6 h-6 bg-red-500 rounded-full animate-ping"></div>
        )}
      </div>

      <div className="h-8">
        {isRecording && (
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse"></span>
            <span className="text-sm text-gray-600">
              正在录音 {formatDuration(duration)} / {formatDuration(maxDuration)}
            </span>
          </div>
        )}
        {recorded && !isRecording && (
          <div className="flex items-center gap-2">
            <span className="text-sm text-field-600 font-medium">
              ✓ 已录制 {formatDuration(duration)}
            </span>
            {duration >= maxDuration && (
              <span className="text-xs text-orange-500">（已达最大时长）</span>
            )}
          </div>
        )}
      </div>

      {isRecording && (
        <div className="w-full bg-gray-200 rounded-full h-1.5 overflow-hidden">
          <div
            className="bg-red-500 h-full transition-all duration-1000"
            style={{ width: `${Math.min((duration / maxDuration) * 100, 100)}%` }}
          ></div>
        </div>
      )}

      {recorded && !isRecording && recordedUrlRef.current && (
        <>
          <audio ref={audioPlayerRef} src={recordedUrlRef.current} preload="metadata" />
          <div className="w-full bg-warm-50 rounded-2xl p-3 border border-warm-100">
            <div className="flex items-center gap-3">
              <button
                onClick={togglePlay}
                className="w-10 h-10 bg-warm-500 text-white rounded-full flex items-center justify-center btn-bounce shadow-warm flex-shrink-0"
              >
                {isPlaying ? <Pause size={18} fill="white" /> : <Play size={18} fill="white" />}
              </button>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1 mb-1">
                  {[...Array(10)].map((_, i) => (
                    <div
                      key={i}
                      className={`w-1 bg-warm-400 rounded-full transition-all ${
                        isPlaying ? "animate-pulse" : ""
                      }`}
                      style={{
                        height: `${5 + Math.sin(i * 0.7) * 7}px`,
                        animationDelay: `${i * 0.07}s`,
                        opacity: duration > 0 && playbackTime > (i / 10) * duration ? 1 : 0.3,
                      }}
                    />
                  ))}
                </div>
                <div className="flex justify-between text-xs text-gray-500">
                  <span>{formatDuration(playbackTime)}</span>
                  <span>{formatDuration(duration)}</span>
                </div>
              </div>
              <Volume2 size={16} className="text-warm-400 flex-shrink-0" />
            </div>
          </div>
        </>
      )}

      {recorded && !isRecording && (
        <div className="flex gap-2">
          {!showSendButton && (
            <button
              onClick={clearRecording}
              className="flex items-center gap-2 px-5 py-2.5 bg-gray-100 text-gray-600 rounded-full font-medium hover:bg-gray-200 transition-colors"
            >
              <Trash2 size={16} />
              删除重录
            </button>
          )}
          {showSendButton && (
            <>
              <button
                onClick={clearRecording}
                className="flex items-center gap-2 px-5 py-2.5 bg-gray-100 text-gray-600 rounded-full font-medium hover:bg-gray-200 transition-colors"
              >
                <Trash2 size={16} />
                重录
              </button>
              <button
                onClick={() => {
                  if (pendingResult) {
                    const audio = audioPlayerRef.current;
                    if (audio) {
                      audio.pause();
                      audio.currentTime = 0;
                    }
                    onRecordingComplete(pendingResult);
                    if (recordedUrlRef.current) {
                      URL.revokeObjectURL(recordedUrlRef.current);
                      recordedUrlRef.current = null;
                    }
                    setRecorded(false);
                    setDuration(0);
                    setPendingResult(null);
                    setIsPlaying(false);
                    setPlaybackTime(0);
                  }
                }}
                disabled={disabled || !pendingResult}
                className="flex items-center gap-2 px-5 py-2.5 bg-warm-500 text-white rounded-full font-medium shadow-warm btn-bounce hover:bg-warm-600 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {sendButtonText}
              </button>
            </>
          )}
        </div>
      )}

      {!recorded && !isRecording && (
        <p className="text-sm text-gray-500">{hintText}</p>
      )}
    </div>
  );
}
