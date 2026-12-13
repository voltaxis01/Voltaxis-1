import { useState } from 'react';
import { CarFront } from 'lucide-react';

interface VehicleImageProps {
  src?: string;
  alt: string;
  className?: string;
  label?: string;
}

export function VehicleImage({ src, alt, className = 'w-full h-full object-cover', label }: VehicleImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div className="w-full h-full bg-[#1C1C1C] text-white flex flex-col items-center justify-center p-6 text-center">
        <CarFront className="w-8 h-8 text-[#8A8A8A] mb-2" strokeWidth={1.5} />
        <span className="text-sm font-medium text-white/90">{label || alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
