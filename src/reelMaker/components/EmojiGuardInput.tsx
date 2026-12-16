import type { InputHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { EMOJI_NOTICE_MESSAGE, stripEmojis } from '../rules';

interface GuardedInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  value: string;
  onChangeValue: (cleaned: string) => void;
  onEmojiRejected: (message: string) => void;
}

export function GuardedInput({
  value,
  onChangeValue,
  onEmojiRejected,
  ...rest
}: GuardedInputProps) {
  return (
    <input
      {...rest}
      value={value}
      onChange={(e) => {
        const { cleaned, removed } = stripEmojis(e.target.value);
        if (removed) onEmojiRejected(EMOJI_NOTICE_MESSAGE);
        onChangeValue(cleaned);
      }}
    />
  );
}

interface GuardedTextareaProps
  extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange'> {
  value: string;
  onChangeValue: (cleaned: string) => void;
  onEmojiRejected: (message: string) => void;
}

export function GuardedTextarea({
  value,
  onChangeValue,
  onEmojiRejected,
  ...rest
}: GuardedTextareaProps) {
  return (
    <textarea
      {...rest}
      value={value}
      onChange={(e) => {
        const { cleaned, removed } = stripEmojis(e.target.value);
        if (removed) onEmojiRejected(EMOJI_NOTICE_MESSAGE);
        onChangeValue(cleaned);
      }}
    />
  );
}
