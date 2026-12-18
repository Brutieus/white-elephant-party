export interface Avatar3DInfo {
  id: string;
  src: string;
  bustSrc: string;
  label: string;
}

export const AVATAR_3D_LIST: Avatar3DInfo[] = [
  { id: '🎅', src: '/art/avatars/santa.jpg', bustSrc: '/art/characters/santa.png', label: 'Santa' },
  { id: '🤶', src: '/art/avatars/mrs-claus.jpg', bustSrc: '/art/characters/mrs-claus.png', label: 'Mrs. Claus' },
  { id: '🧝', src: '/art/avatars/elf.jpg', bustSrc: '/art/characters/elf.png', label: 'Elf' },
  { id: '🧊', src: '/art/avatars/yeti.jpg', bustSrc: '/art/characters/yeti.png', label: 'Yeti' },
  { id: '👹', src: '/art/avatars/grump.jpg', bustSrc: '/art/characters/grump.png', label: 'Grump' },
  { id: '🦌', src: '/art/avatars/reindeer.jpg', bustSrc: '/art/characters/reindeer.png', label: 'Reindeer' },
  { id: '⛄', src: '/art/avatars/snowman.jpg', bustSrc: '/art/characters/snowman.png', label: 'Snowman' },
  { id: '🐘', src: '/art/avatars/elephant.jpg', bustSrc: '/art/characters/elephant.png', label: 'White Elephant' },
  { id: '🐻‍❄️', src: '/art/avatars/polar-bear.jpg', bustSrc: '/art/characters/polar-bear.png', label: 'Polar Bear' },
  { id: '🍪', src: '/art/avatars/gingerbread.jpg', bustSrc: '/art/characters/gingerbread.png', label: 'Gingerbread' },
  { id: '🐧', src: '/art/avatars/penguin.jpg', bustSrc: '/art/characters/penguin.png', label: 'Penguin' },
  { id: '💂', src: '/art/avatars/nutcracker.jpg', bustSrc: '/art/characters/nutcracker.png', label: 'Nutcracker' },
];

export const AVATAR_3D_MAP: Record<string, Avatar3DInfo> = Object.fromEntries(
  AVATAR_3D_LIST.map((a) => [a.id, a])
);

interface PlayerAvatarProps {
  avatar: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<PlayerAvatarProps['size']>, string> = {
  xs: 'h-6 w-6 text-sm',
  sm: 'h-8 w-8 text-lg',
  md: 'h-11 w-11 text-2xl',
  lg: 'h-14 w-14 text-3xl',
  xl: 'h-20 w-20 text-4xl',
};

export function PlayerAvatar({ avatar, size = 'md', className = '' }: PlayerAvatarProps) {
  const info = AVATAR_3D_MAP[avatar];
  const dims = SIZE_CLASSES[size];

  if (info) {
    return (
      <img
        src={info.src}
        alt={info.label}
        draggable={false}
        className={`inline-block shrink-0 rounded-full object-cover border-2 border-amber-200/80 shadow-[0_4px_12px_rgba(0,0,0,0.45),inset_0_2px_4px_rgba(255,255,255,0.4)] ${dims} ${className}`}
      />
    );
  }

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-emerald-950/90 border-2 border-amber-200/50 ${dims} ${className}`}
    >
      {avatar}
    </span>
  );
}
