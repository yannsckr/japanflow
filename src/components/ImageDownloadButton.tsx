import { useRef, useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { getSignedUrl } from '@/lib/signedUrl';
import { imageDownloadName } from '@/lib/imageDownloadName';

interface Props {
  src: string;
  filename?: string;
  resolved?: boolean;
  iconOnly?: boolean;
  className?: string;
}

export default function ImageDownloadButton({
  src,
  filename,
  resolved = false,
  iconOnly = false,
  className,
}: Props) {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);

  async function download() {
    if (!src || lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      const url = resolved || /^(blob:|data:image\/)/i.test(src) ? src : await getSignedUrl(src);
      if (!url) throw new Error('Origem indisponível');
      const address = new URL(url, document.baseURI);
      if (
        !['http:', 'https:', 'blob:', 'data:'].includes(address.protocol) ||
        address.username ||
        address.password ||
        (address.protocol === 'data:' && !/^data:image\//i.test(url))
      )
        throw new Error('Origem inválida');
      const response = await fetch(address.href);
      if (!response.ok) throw new Error('Imagem indisponível');
      const blob = await response.blob();
      if (!blob.size || /^(text\/html|application\/json)/i.test(blob.type))
        throw new Error('Resposta inválida');
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      try {
        anchor.href = objectUrl;
        anchor.download = imageDownloadName(src, blob.type, filename);
        document.body.appendChild(anchor);
        anchor.click();
      } finally {
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 30000);
      }
    } catch {
      toast.error('Não foi possível baixar a imagem. Tente novamente.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      size={iconOnly ? 'icon' : 'sm'}
      className={className}
      disabled={busy || !src}
      aria-label="Baixar imagem"
      title="Baixar imagem"
      aria-busy={busy}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        void download();
      }}
    >
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
      {!iconOnly && <span className="ml-2">{busy ? 'Baixando…' : 'Baixar imagem'}</span>}
    </Button>
  );
}
