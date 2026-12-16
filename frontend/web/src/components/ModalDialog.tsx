import type { ReactNode } from 'react';
import { Icon } from './Icon';

interface ModalDialogProps {
  title: string;
  onClose: () => void;
  maxWidthClass?: string;
  children: ReactNode;
}

export function ModalDialog({
  title,
  onClose,
  maxWidthClass = 'max-w-lg',
  children,
}: ModalDialogProps) {
  return (
    <div
      className="fixed inset-0 z-50 bg-on-surface/35 backdrop-blur-xs flex items-center justify-center p-gutter-md"
      onClick={onClose}
    >
      <div
        className={`w-full ${maxWidthClass} rounded-lg bg-surface-container-lowest border border-outline p-gutter-lg shadow-xl flex flex-col gap-gutter-md`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-outline pb-gutter-sm">
          <h3 className="font-headline text-headline-md text-on-surface">{title}</h3>
          <button type="button" onClick={onClose} className="text-muted-taupe hover:text-on-surface">
            <Icon name="close" size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
