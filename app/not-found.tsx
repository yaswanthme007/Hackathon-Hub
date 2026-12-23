import Link from 'next/link';
import { buttonClass } from '@/components/ui/Button';
import { Page } from '@/components/ui/Page';

export default function NotFound() {
  return <Page title="Page not found" lead="The link is wrong, or that hackathon is over and was removed."><Link href="/" className={buttonClass()}>Go to the board</Link></Page>;
}
