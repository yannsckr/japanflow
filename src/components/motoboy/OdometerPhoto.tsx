import ExpandedImageLink from '@/components/ExpandedImageLink';
import { useEffect, useState } from 'react';
import { getBlob, ref } from 'firebase/storage';
import { storage } from '@/lib/firebase';
export default function OdometerPhoto({ path, label }: { path?: string; label: string }) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    let objectUrl = '';
    setUrl('');
    setError(false);
    if (path && /^odometer-proof\/[\w-]+\/[\w-]+\.(jpg|jpeg|png|webp)$/.test(path)) {
      void getBlob(ref(storage, path), 8 * 1024 * 1024)
        .then(async (blob) => {
          const header = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
          const jpeg = header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
          const png = [137, 80, 78, 71, 13, 10, 26, 10].every((byte, i) => header[i] === byte);
          const webp =
            String.fromCharCode(...header.slice(0, 4)) === 'RIFF' &&
            String.fromCharCode(...header.slice(8, 12)) === 'WEBP';
          const type = jpeg ? 'image/jpeg' : png ? 'image/png' : webp ? 'image/webp' : '';
          if (!type || blob.size > 8 * 1024 * 1024) throw new Error('Invalid odometer image');
          if (!active) return;
          objectUrl = URL.createObjectURL(blob.slice(0, blob.size, type));
          setUrl(objectUrl);
        })
        .catch(() => {
          if (active) setError(true);
        });
    } else if (path) setError(true);
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [path]);
  return (
    <div className="rounded-lg border p-3">
      <p className="mb-2 text-xs font-medium">Odômetro · {label}</p>
      {url ? (
        <ExpandedImageLink href={url} target="_blank" rel="noreferrer">
          <img
            src={url}
            alt={`Odômetro de ${label}`}
            className="h-36 w-full rounded-md object-contain"
          />
        </ExpandedImageLink>
      ) : (
        <p className="text-xs text-muted-foreground">
          {error
            ? 'Foto indisponível (acesso ou conexão).'
            : path
              ? 'Carregando foto…'
              : 'Sem comprovante registrado.'}
        </p>
      )}
    </div>
  );
}
