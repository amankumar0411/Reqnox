import type { SVGProps } from 'react';

export type IconName =
  | 'analytics'
  | 'terminal'
  | 'folder_open'
  | 'vpn_key'
  | 'monitor_heart'
  | 'warning'
  | 'history'
  | 'tune'
  | 'notifications'
  | 'search'
  | 'expand_more'
  | 'left_panel_close'
  | 'left_panel_open'
  | 'play_arrow'
  | 'pause'
  | 'close'
  | 'check'
  | 'content_copy'
  | 'add'
  | 'delete'
  | 'edit'
  | 'lock'
  | 'visibility'
  | 'visibility_off'
  | 'upload_file'
  | 'download'
  | 'send'
  | 'bolt'
  | 'shield'
  | 'logout'
  | 'arrow_forward'
  | 'refresh'
  | 'chevron_right'
  | 'menu';

interface IconProps extends SVGProps<SVGSVGElement> {
  name: IconName;
  size?: number;
}

export function Icon({ name, size = 18, className = '', ...props }: IconProps) {
  const baseProps = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
    className: `shrink-0 ${className}`.trim(),
    ...props,
  };

  switch (name) {
    case 'analytics':
      return (
        <svg {...baseProps}>
          <path d="M4 19h16" />
          <path d="M7 15v-4" />
          <path d="M12 15V7" />
          <path d="M17 15v-6" />
        </svg>
      );
    case 'terminal':
      return (
        <svg {...baseProps}>
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M7 9l3 3-3 3" />
          <path d="M13 15h4" />
        </svg>
      );
    case 'folder_open':
      return (
        <svg {...baseProps}>
          <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v1H3V7z" />
          <path d="M3 10h18l-1.5 8a2 2 0 0 1-2 1.5H6.5a2 2 0 0 1-2-1.5L3 10z" />
        </svg>
      );
    case 'vpn_key':
      return (
        <svg {...baseProps}>
          <circle cx="8" cy="12" r="3.5" />
          <path d="M11.5 12H21" />
          <path d="M17 12v3" />
          <path d="M20 12v2" />
        </svg>
      );
    case 'monitor_heart':
      return (
        <svg {...baseProps}>
          <rect x="3" y="4" width="18" height="14" rx="2" />
          <path d="M6 11h3l2-3 2 6 2-3h3" />
          <path d="M8 21h8" />
        </svg>
      );
    case 'warning':
      return (
        <svg {...baseProps}>
          <path d="M12 3L2.5 20h19L12 3z" />
          <path d="M12 9v5" />
          <circle cx="12" cy="17" r="0.6" fill="currentColor" />
        </svg>
      );
    case 'history':
      return (
        <svg {...baseProps}>
          <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
          <path d="M3 3v5h5" />
          <path d="M12 7v5l3 2" />
        </svg>
      );
    case 'tune':
      return (
        <svg {...baseProps}>
          <path d="M4 6h10M18 6h2M14 4v4" />
          <path d="M4 12h4M12 12h8M8 10v4" />
          <path d="M4 18h12M20 18h0M16 16v4" />
        </svg>
      );
    case 'notifications':
      return (
        <svg {...baseProps}>
          <path d="M6 8a6 6 0 1 1 12 0c0 5 2 7 2 7H4s2-2 2-7z" />
          <path d="M10 19a2 2 0 0 0 4 0" />
        </svg>
      );
    case 'search':
      return (
        <svg {...baseProps}>
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-4.2-4.2" />
        </svg>
      );
    case 'expand_more':
      return (
        <svg {...baseProps}>
          <path d="M6 9l6 6 6-6" />
        </svg>
      );
    case 'chevron_right':
      return (
        <svg {...baseProps}>
          <path d="M9 6l6 6-6 6" />
        </svg>
      );
    case 'left_panel_close':
      return (
        <svg {...baseProps}>
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M9 4v16" />
          <path d="M15 9l-3 3 3 3" />
        </svg>
      );
    case 'left_panel_open':
      return (
        <svg {...baseProps}>
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M9 4v16" />
          <path d="M13 9l3 3-3 3" />
        </svg>
      );
    case 'play_arrow':
      return (
        <svg {...baseProps}>
          <polygon points="7,5 19,12 7,19" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'pause':
      return (
        <svg {...baseProps}>
          <rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none" />
          <rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'close':
      return (
        <svg {...baseProps}>
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      );
    case 'check':
      return (
        <svg {...baseProps}>
          <path d="M5 12l4.5 4.5L19 7" />
        </svg>
      );
    case 'content_copy':
      return (
        <svg {...baseProps}>
          <rect x="9" y="9" width="11" height="11" rx="2" />
          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
        </svg>
      );
    case 'add':
      return (
        <svg {...baseProps}>
          <path d="M12 5v14M5 12h14" />
        </svg>
      );
    case 'delete':
      return (
        <svg {...baseProps}>
          <path d="M4 7h16" />
          <path d="M9 7V4h6v3" />
          <path d="M6 7l1 13h10l1-13" />
        </svg>
      );
    case 'edit':
      return (
        <svg {...baseProps}>
          <path d="M4 20h4l10.5-10.5a2 2 0 0 0-4-4L4 16v4z" />
        </svg>
      );
    case 'lock':
      return (
        <svg {...baseProps}>
          <rect x="5" y="11" width="14" height="10" rx="2" />
          <path d="M8 11V7a4 4 0 1 1 8 0v4" />
        </svg>
      );
    case 'visibility':
      return (
        <svg {...baseProps}>
          <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z" />
          <circle cx="12" cy="12" r="2.5" />
        </svg>
      );
    case 'visibility_off':
      return (
        <svg {...baseProps}>
          <path d="M3 3l18 18" />
          <path d="M10.6 10.6a2.5 2.5 0 0 0 3.4 3.4" />
          <path d="M6.7 6.7C4 8.5 2 12 2 12s3.5 6 10 6c2 0 3.7-.5 5.2-1.3" />
          <path d="M9.9 4.3A10.6 10.6 0 0 1 12 4c6.5 0 10 8 10 8a17 17 0 0 1-2.4 3.5" />
        </svg>
      );
    case 'upload_file':
      return (
        <svg {...baseProps}>
          <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" />
          <path d="M14 3v6h6" />
          <path d="M12 17v-5M9.5 14.5L12 12l2.5 2.5" />
        </svg>
      );
    case 'download':
      return (
        <svg {...baseProps}>
          <path d="M12 4v11M7.5 11.5L12 16l4.5-4.5" />
          <path d="M4 19h16" />
        </svg>
      );
    case 'send':
      return (
        <svg {...baseProps}>
          <path d="M22 2L11 13" />
          <path d="M22 2l-7 20-4-9-9-4 20-7z" />
        </svg>
      );
    case 'bolt':
      return (
        <svg {...baseProps}>
          <polygon points="13,2 4,14 11,14 10,22 20,10 13,10" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'shield':
      return (
        <svg {...baseProps}>
          <path d="M12 3l8 3v6c0 5-3.4 8.5-8 10-4.6-1.5-8-5-8-10V6l8-3z" />
          <path d="M9 12l2 2 4-4" />
        </svg>
      );
    case 'logout':
      return (
        <svg {...baseProps}>
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <path d="M16 17l5-5-5-5" />
          <path d="M21 12H9" />
        </svg>
      );
    case 'arrow_forward':
      return (
        <svg {...baseProps}>
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      );
    case 'refresh':
      return (
        <svg {...baseProps}>
          <path d="M21 12a9 9 0 1 1-2.64-6.36" />
          <path d="M21 3v6h-6" />
        </svg>
      );
    case 'menu':
      return (
        <svg {...baseProps}>
          <path d="M4 9h16M4 15h16" />
        </svg>
      );
  }
}
