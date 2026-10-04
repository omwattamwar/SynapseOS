"use client";

import { QRCodeSVG } from 'qrcode.react';
import { Download } from 'lucide-react';
import { useRef } from 'react';

interface RoomQRCodeProps {
  roomId: string;
  roomNumber: string;
  buildingName: string;
  baseUrl?: string;
}

export default function RoomQRCode({ roomId, roomNumber, buildingName, baseUrl }: RoomQRCodeProps) {
  const qrRef = useRef<HTMLDivElement>(null);
  
  // Create absolute URL based on custom baseUrl, window.location, or fallback
  const effectiveBaseUrl = (baseUrl && baseUrl.trim().length > 0)
    ? baseUrl.trim().replace(/\/+$/, '')
    : (typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000');

  const url = `${effectiveBaseUrl}/dashboard/raise-complaint?roomId=${encodeURIComponent(roomId)}`;

  const downloadQR = async () => {
    if (!qrRef.current) return;
    try {
      const { toPng } = await import('html-to-image');
      const dataUrl = await toPng(qrRef.current, { cacheBust: true, backgroundColor: '#ffffff' });
      const link = document.createElement('a');
      link.download = `QR_${buildingName.replace(/\s+/g, '_')}_${roomNumber}.png`;
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.error('Failed to generate image', err);
    }
  };

  return (
    <div className="flex flex-col items-center p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm w-full">
      <div ref={qrRef} className="p-4 bg-white rounded-lg flex flex-col items-center w-full">
        <QRCodeSVG value={url} size={180} level="H" includeMargin={true} />
        <div className="text-center mt-3 text-slate-800">
          <p className="font-bold text-base">{buildingName}</p>
          <p className="font-semibold text-xs text-slate-600">Room {roomNumber}</p>
          <p className="text-[10px] text-slate-400 mt-1 font-mono truncate max-w-[200px]" title={url}>
            {url}
          </p>
        </div>
      </div>
      
      <button 
        onClick={downloadQR}
        className="mt-4 flex items-center justify-center gap-2 w-full px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-md shadow-sm transition-colors"
      >
        <Download className="h-3.5 w-3.5" /> Download QR
      </button>
    </div>
  );
}
