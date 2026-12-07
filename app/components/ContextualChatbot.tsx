'use client';

import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';

const Chatbot = dynamic(() => import('./Chatbot'), { ssr: false });

export default function ContextualChatbot() {
  const pathname = usePathname();
  const isBackOfficeOrPrint = pathname.startsWith('/admin') || pathname.startsWith('/receipt');

  if (isBackOfficeOrPrint) return null;
  return <Chatbot />;
}
