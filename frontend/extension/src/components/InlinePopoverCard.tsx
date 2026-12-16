import React from 'react';
import { Icon } from './Icon';

interface InlinePopoverCardProps {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

export const InlinePopoverCard: React.FC<InlinePopoverCardProps> = ({
  title,
  onClose,
  children,
}) => (
  <div className="p-2.5 rounded-md bg-surface-container-low border border-apricot-conduit flex flex-col gap-2">
    <div className="flex items-center justify-between">
      <span className="font-label text-label-sm text-on-surface">{title}</span>
      <button type="button" onClick={onClose} className="text-muted-taupe">
        <Icon name="close" className="w-3.5 h-3.5" />
      </button>
    </div>
    {children}
  </div>
);
