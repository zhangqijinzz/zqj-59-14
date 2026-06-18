import AudioRecorder from "@/components/common/AudioRecorder";

interface VoiceRecorderProps {
  onSend: (voiceData: string) => void;
  disabled?: boolean;
}

export default function VoiceRecorder({ onSend, disabled }: VoiceRecorderProps) {
  return (
    <AudioRecorder
      onRecordingComplete={(result) => {
        onSend(`语音消息 (${Math.floor(result.duration / 60)}:${(result.duration % 60).toString().padStart(2, "0")})`);
      }}
      disabled={disabled}
      maxDuration={60}
      showSendButton
      sendButtonText="让小雁子送给爸爸妈妈"
      hintText="点击麦克风，说说你想对爸爸妈妈说的话"
    />
  );
}
