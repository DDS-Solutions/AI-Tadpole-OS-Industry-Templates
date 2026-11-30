import { useId, useState } from 'react';
import { HelpCircle } from 'lucide-react';

interface HelpTipProps {
  label: string;
  title?: string;
  description: string;
  example?: string;
  className?: string;
}

export default function HelpTip({
  label,
  title,
  description,
  example,
  className = '',
}: HelpTipProps) {
  const popoverId = `helptip-${useId().replace(/:/g, '')}`;
  const [isOpen, setIsOpen] = useState(false);

  return (
    <span className={`inline-flex items-center align-middle ${className}`}>
      <button
        type="button"
        popoverTarget={popoverId}
        aria-label={`More about ${label}`}
        aria-expanded={isOpen}
        onClick={(e) => e.stopPropagation()}
        className="focus-sovereign help-tip-trigger inline-flex items-center justify-center w-5 h-5 rounded-full text-zinc-500 hover:text-cyber-green hover:bg-cyber-green/10 transition-colors cursor-pointer"
      >
        <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
      <div
        id={popoverId}
        popover="auto"
        role="tooltip"
        onToggle={(event) => {
          const toggleEvent = event.nativeEvent as ToggleEvent;
          setIsOpen(toggleEvent.newState === 'open');
        }}
        className="help-tip-popover"
      >
        <div className="help-tip-content">
          {title && (
            <div className="text-[11px] font-semibold text-white mb-1">{title}</div>
          )}
          <p className="text-xs text-zinc-300 leading-relaxed">{description}</p>
          {example && (
            <p className="mt-1.5 pt-1.5 border-t border-zinc-800 text-[11px] font-mono text-cyber-green/90 break-words">
              {example}
            </p>
          )}
        </div>
      </div>
    </span>
  );
}
