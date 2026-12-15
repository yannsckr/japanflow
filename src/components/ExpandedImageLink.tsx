import { useState, type AnchorHTMLAttributes } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import ImageDownloadButton from './ImageDownloadButton';

type Props = AnchorHTMLAttributes<HTMLAnchorElement> & { filename?: string };

export function ExpandedImageDialog({
  src,
  filename,
  onClose,
}: {
  src: string;
  filename?: string;
  onClose: () => void;
}) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-h-[94dvh] w-[95vw] max-w-[95vw] gap-2 p-2">
        <DialogTitle className="sr-only">Imagem ampliada</DialogTitle>
        <DialogDescription className="sr-only">
          Visualização em tamanho ampliado e download da imagem.
        </DialogDescription>
        <div className="flex justify-center pr-10">
          <ImageDownloadButton src={src} filename={filename} resolved />
        </div>
        <img
          src={src}
          alt={filename || 'Imagem ampliada'}
          className="max-h-[78dvh] w-full rounded-xl object-contain"
        />
      </DialogContent>
    </Dialog>
  );
}

// Mantém a miniatura e a navegação por teclado; a imagem abre dentro do JapanFlow.
export default function ExpandedImageLink({ href, filename, children, ...props }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <a
        {...props}
        href={href}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          if (href) setOpen(true);
        }}
      >
        {children}
      </a>
      {open && href && (
        <ExpandedImageDialog src={href} filename={filename} onClose={() => setOpen(false)} />
      )}
    </>
  );
}
