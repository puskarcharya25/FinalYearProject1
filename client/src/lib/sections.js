import {
  BookOpen, ChartColumn, House, Inbox, Plug, ShoppingBag, Sparkles, Ticket, Users,
} from 'lucide-react';

// Every section of the app. One with "soon" opens the Coming soon page:
// when you build the real page, add its route in main.jsx and delete "soon".
export const SECTIONS = [
  { path: '/', label: 'Home', icon: House, nav: true, mobile: true },
  { path: '/inbox', label: 'Inbox', icon: Inbox, nav: true, mobile: true, soon: 'Read and answer every customer message in one place.' },
  { path: '/contacts', label: 'Contacts', icon: Users, nav: true, mobile: true },
  { path: '/tickets', label: 'Tickets', icon: Ticket, nav: true, mobile: true },
  { path: '/channels', label: 'Channels', icon: Plug, nav: true },
  { path: '/knowledge', label: 'Knowledge', icon: BookOpen, nav: true },
  { path: '/shop', label: 'Shop', icon: ShoppingBag, nav: true },
  { path: '/assistant', label: 'Assistant', icon: Sparkles, nav: true },
  { path: '/analytics', label: 'Analytics', icon: ChartColumn, nav: true, mobile: true },
];
