import {
  Briefcase,
  Car,
  Film,
  Fuel,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  Laptop,
  Percent,
  Plane,
  Repeat,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Tag,
  Utensils,
  Wallet,
  Zap
} from "lucide-react";

const ICON_MAP = {
  tag: Tag,
  utensils: Utensils,
  "shopping-cart": ShoppingCart,
  car: Car,
  fuel: Fuel,
  "shopping-bag": ShoppingBag,
  home: Home,
  zap: Zap,
  "graduation-cap": GraduationCap,
  "heart-pulse": HeartPulse,
  film: Film,
  plane: Plane,
  repeat: Repeat,
  sparkles: Sparkles,
  briefcase: Briefcase,
  laptop: Laptop,
  gift: Gift,
  percent: Percent,
  wallet: Wallet
};

export default function CategoryIcon({ name = "tag", size = 16 }) {
  const Icon = ICON_MAP[name] || Tag;
  return <Icon size={size} />;
}
