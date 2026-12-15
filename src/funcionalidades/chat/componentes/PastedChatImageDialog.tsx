import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Send } from 'lucide-react';

type Props = {
  file: File;
  initialCaption: string;
  busy: boolean;
  onCancel: () => void;
  onSend: (caption: string) => void;
};
export default function PastedChatImageDialog({
  file,
  initialCaption,
  busy,
  onCancel,
  onSend,
}: Props) {
  const [caption, setCaption] = useState(initialCaption);
  const [preview, setPreview] = useState('');
  useEffect(() => {
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onCancel();
      }}
    >
      <DialogContent
        className="max-w-xl"
        onEscapeKeyDown={(e) => {
          if (busy) e.preventDefault();
        }}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>Confirmar envio de imagem</DialogTitle>
          <DialogDescription>Confira a imagem e a legenda antes de enviar.</DialogDescription>
        </DialogHeader>
        <div className="flex min-h-24 items-center justify-center rounded-xl bg-muted/30 p-2">
          {preview && (
            <img
              src={preview}
              alt="Prévia da imagem colada"
              className="max-h-[42dvh] max-w-full rounded-lg object-contain"
            />
          )}
        </div>
        <label className="space-y-1 text-sm">
          <span>Legenda da imagem</span>
          <Textarea
            value={caption}
            disabled={busy}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Adicionar legenda…"
            rows={3}
          />
        </label>
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={onCancel}>
            Cancelar
          </Button>
          <Button disabled={busy || !preview} onClick={() => onSend(caption)} className="gap-2">
            <Send size={16} />
            {busy ? 'Enviando…' : 'Enviar imagem'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
