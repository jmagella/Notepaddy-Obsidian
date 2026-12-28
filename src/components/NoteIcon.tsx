import {
  FileText,
  Book,
  Code,
  Image as ImageIcon,
  Music,
  Video,
  Link as LinkIcon,
  Map,
  Calendar,
  CheckSquare,
  Star,
  Heart,
  Flag,
  Bookmark,
  Briefcase,
  Coffee,
  Zap,
  Target,
  Award,
  Globe,
} from 'lucide-react';

export const ICON_LIST = [
  'FileText',
  'Book',
  'Code',
  'Image',
  'Music',
  'Video',
  'Link',
  'Map',
  'Calendar',
  'CheckSquare',
  'Star',
  'Heart',
  'Flag',
  'Bookmark',
  'Briefcase',
  'Coffee',
  'Zap',
  'Target',
  'Award',
  'Globe',
];

export const NoteIcon = ({
  name,
  size = 16,
  className = '',
}: {
  name: string;
  size?: number;
  className?: string;
}) => {
  const icons: Record<string, any> = {
    FileText,
    Book,
    Code,
    Image: ImageIcon,
    Music,
    Video,
    Link: LinkIcon,
    Map,
    Calendar,
    CheckSquare,
    Star,
    Heart,
    Flag,
    Bookmark,
    Briefcase,
    Coffee,
    Zap,
    Target,
    Award,
    Globe,
  };
  const Icon = icons[name];
  return Icon ? <Icon size={size} className={className} /> : null;
};
