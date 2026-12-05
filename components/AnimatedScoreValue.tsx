import React, { useEffect, useRef, useState } from 'react';
import { useReducedMotionPreference } from '../hooks/useReducedMotionPreference';

export interface AnimatedScoreValueProps {
  value: number;
  className?: string;
}

export const AnimatedScoreValue: React.FC<AnimatedScoreValueProps> = ({
  value,
  className = '',
}) => {
  const reducedMotion = useReducedMotionPreference();
  const prevRef = useRef<number>(value);
  const [pulseKey, setPulseKey] = useState(0);

  useEffect(() => {
    if (value > prevRef.current) {
      setPulseKey(prev => prev + 1);
    }
    prevRef.current = value;
  }, [value]);

  const animClass =
    pulseKey > 0
      ? reducedMotion
        ? 'runic-score-glow'
        : 'runic-score-bounce'
      : '';

  return (
    <span key={pulseKey} className={`${animClass} ${className}`.trim()}>
      {value.toLocaleString()}
    </span>
  );
};
