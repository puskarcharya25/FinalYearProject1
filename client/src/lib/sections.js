import {
  BookOpen, ChartColumn, House, Inbox, Plug, ShoppingBag, Sparkles, Ticket, Users,
} from 'lucide-react';

// Every section of the app. One with "soon" opens the Coming soon page:
// when you build the real page, add its route in main.jsx and delete "soon".
export const SECTIONS = [
  { path: '/', label: 'Home', icon: House, nav: true, mobile: true },
  { path: '/inbox', label: 'Inbox', icon: Inbox, nav: true, mobile: true, soon: 'Read and answer every customer message in one place.' },
  { path: '/contacts', label: 'Contacts', icon: Users, nav: true, mobile: true, soon: 'See who your customers are and everything they have asked you.' },
  { path: '/tickets', label: 'Tickets', icon: Ticket, nav: true, mobile: true, soon: 'Keep track of requests that need more than a quick reply.' },
  { path: '/channels', label: 'Channels', icon: Plug, nav: true, soon: 'Connect WhatsApp, Instagram and Messenger to your inbox.' },
  { path: '/knowledge', label: 'Knowledge', icon: BookOpen, nav: true, soon: 'Tell Optimus about your business so it can answer the way you would.' },
  { path: '/assistant', label: 'Assistant', icon: Sparkles, nav: true, soon: 'Choose when Optimus replies for you and when it hands over to your team.' },
  { path: '/analytics', label: 'Analytics', icon: ChartColumn, nav: true, mobile: true },
  { path: '/shop', label: 'Shop', icon: ShoppingBag, soon: 'Link your online shop to check stock and orders while you chat.' },
];
