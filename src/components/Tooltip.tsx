import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';

interface TooltipProps {
  content: string;
  children: React.ReactNode;
  position?: 'top' | 'bottom' | 'left' | 'right';
  delay?: number;
}

export function Tooltip({ content, children, position = 'top', delay = 150 }: TooltipProps) {
  const [isVisible, setIsVisible] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showTooltip = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      setIsVisible(true);
    }, delay);
  };

  const hideTooltip = () => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }
    setIsVisible(false);
  };

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  const getPositionClasses = () => {
    switch (position) {
      case 'top':
        return 'bottom-full left-1/2 -translate-x-1/2 mb-2';
      case 'bottom':
        return 'top-full left-1/2 -translate-x-1/2 mt-2';
      case 'left':
        return 'right-full top-1/2 -translate-y-1/2 mr-2';
      case 'right':
        return 'left-full top-1/2 -translate-y-1/2 ml-2';
      default:
        return 'bottom-full left-1/2 -translate-x-1/2 mb-2';
    }
  };

  const getInitialAnimation = () => {
    switch (position) {
      case 'top':
        return { opacity: 0, scale: 0.95, y: 4, x: '-50%' };
      case 'bottom':
        return { opacity: 0, scale: 0.95, y: -4, x: '-50%' };
      case 'left':
        return { opacity: 0, scale: 0.95, x: 4, y: '-50%' };
      case 'right':
        return { opacity: 0, scale: 0.95, x: -4, y: '-50%' };
      default:
        return { opacity: 0, scale: 0.95, y: 4, x: '-50%' };
    }
  };

  const getAnimateAnimation = () => {
    switch (position) {
      case 'top':
      case 'bottom':
        return { opacity: 1, scale: 1, y: 0, x: '-50%' };
      case 'left':
      case 'right':
        return { opacity: 1, scale: 1, x: 0, y: '-50%' };
      default:
        return { opacity: 1, scale: 1, y: 0, x: '-50%' };
    }
  };

  return (
    <div
      className="relative inline-block"
      onMouseEnter={showTooltip}
      onMouseLeave={hideTooltip}
      onFocus={showTooltip}
      onBlur={hideTooltip}
    >
      {children}
      <AnimatePresence>
        {isVisible && (
          <motion.div
            initial={getInitialAnimation()}
            animate={getAnimateAnimation()}
            exit={getInitialAnimation()}
            transition={{ duration: 0.1, ease: 'easeOut' }}
            className={`absolute z-50 px-2 py-1 text-[10px] font-medium text-white bg-slate-900 dark:bg-slate-800 rounded shadow-lg whitespace-nowrap pointer-events-none ${getPositionClasses()}`}
          >
            {content}
            <div
              className={`absolute w-1.5 h-1.5 bg-slate-900 dark:bg-slate-800 rotate-45 ${
                position === 'top'
                  ? 'top-full left-1/2 -translate-x-1/2 -translate-y-1/2'
                  : position === 'bottom'
                  ? 'bottom-full left-1/2 -translate-x-1/2 translate-y-1/2'
                  : position === 'left'
                  ? 'left-full top-1/2 -translate-x-1/2 -translate-y-1/2'
                  : 'right-full top-1/2 translate-x-1/2 -translate-y-1/2'
              }`}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
