// Navigation menu types
export interface NavigationMenuItem {
  label: string;
  muiIconName: string | null;
  untitledUiIconName: string | null;
  isCloseMenuVisible: boolean;
  isMobileMenuVisible: boolean;
  isExternalLink: boolean;
  linkUrl: string;
  isNewsMenu: boolean;
  badgeContent: string | null;
}

export interface NavigationMenuCategory {
  categoryName: string | null;
  items: { menu: NavigationMenuItem }[];
}

// Notification types
export interface NotificationMessage {
  id: string;
  title?: string;
  body?: string;
  createdAt?: string;
  [key: string]: unknown;
}

// Interest/hobby types
export interface UserInterest {
  tagId: string;
  weightId: string;
  name: string;
  color: string;
  iconSet?: string;
  iconName?: string;
}

export interface InterestWeight {
  id: string;
  label: string;
  value: number;
}
