import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Student } from '../../types';
import { useApp } from '../../context/AppContext';
import { SCHOOL_ASSETS } from '../../assets/images';
import { MapPin, QrCode } from 'lucide-react';

interface StudentQrCardProps {
  student: Student;
  orientation?: 'portrait' | 'landscape';
  displayMode?: 'qr_and_barcode' | 'qr_only' | 'barcode_only';
}

export const StudentQrCard: React.FC<StudentQrCardProps> = ({
  student,
  orientation = 'portrait',
  displayMode = 'qr_and_barcode'
}) => {
  const { schoolProfile } = useApp();
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    const qrPayload = student.barcode || student.id;

    QRCode.toDataURL(qrPayload, {
      width: 200,
      margin: 1,
      color: {
        dark: '#064e3b',
        light: '#ffffff'
      },
      errorCorrectionLevel: 'M'
    })
      .then((url) => setQrDataUrl(url))
      .catch((err) => console.error('Error generating QR Code', err));
  }, [student]);

  const logoSrc = schoolProfile.logoUrl || SCHOOL_ASSETS.logo;
  const schoolName = schoolProfile.name || SCHOOL_ASSETS.schoolName;
  const schoolAddress = schoolProfile.address || SCHOOL_ASSETS.address;
  const schoolNpsn = schoolProfile.npsn || SCHOOL_ASSETS.npsn;

  if (orientation === 'landscape') {
    return (
      <div className="w-[360px] h-[228px] rounded-2xl overflow-hidden shadow-lg border-2 border-emerald-800 bg-gradient-to-br from-emerald-50 via-white to-green-50 relative flex flex-col justify-between print:shadow-none print:border-emerald-800 print:break-inside-avoid">
        {/* Top Green Header */}
        <div className="bg-gradient-to-r from-emerald-900 via-emerald-800 to-green-800 px-3 py-2 text-white flex items-center justify-between border-b-2 border-emerald-400">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={logoSrc}
              alt="Logo Al Mishbah"
              className="w-9 h-9 rounded-full border-2 border-emerald-200 object-cover bg-white shrink-0 shadow-xs"
            />
            <div className="min-w-0">
              <div className="text-[10.5px] font-black tracking-wide text-white leading-tight truncate">
                {schoolName.toUpperCase()}
              </div>
              <div className="text-[7.5px] font-bold text-emerald-200 leading-tight tracking-wider">
                KARTU TANDA IDENTITAS SISWA
              </div>
            </div>
          </div>
          <span className="text-[8px] font-extrabold text-white bg-emerald-700/90 border border-emerald-300/60 px-2 py-0.5 rounded-lg shrink-0">
            {student.className}
          </span>
        </div>

        {/* Body (Foto, Nama, Nomor Induk, Alamat — Tanpa Nama Orang Tua) */}
        <div className="px-3 py-2.5 flex-1 flex items-center gap-3 min-h-0">
          <img
            src={student.photoUrl}
            alt={student.name}
            className="w-[68px] h-[86px] rounded-xl object-cover border-2 border-emerald-700 bg-white shrink-0 shadow-sm"
          />

          <div className="flex-1 min-w-0 space-y-1 text-left">
            <div>
              <span className="text-[7px] uppercase font-extrabold tracking-wider text-emerald-700 block">
                Nama Siswa
              </span>
              <h4 className="text-[11.5px] font-black text-emerald-950 leading-tight line-clamp-2">
                {student.name}
              </h4>
            </div>

            <div>
              <span className="text-[7px] uppercase font-extrabold tracking-wider text-emerald-700 block">
                Nomor Induk
              </span>
              <div className="text-[8.5px] font-mono font-bold text-slate-800 truncate">
                {student.nisn}
              </div>
            </div>

            <div>
              <span className="text-[7px] uppercase font-extrabold tracking-wider text-emerald-700 flex items-center gap-0.5">
                <MapPin className="w-2.5 h-2.5" /> Alamat
              </span>
              <p className="text-[8px] text-slate-700 leading-snug line-clamp-2">
                {student.address || '-'}
              </p>
            </div>
          </div>

          {/* QR / Barcode Scan */}
          <div className="shrink-0 flex flex-col items-center justify-center p-1.5 bg-white rounded-xl border border-emerald-300 shadow-2xs">
            {displayMode !== 'barcode_only' ? (
              qrDataUrl ? (
                <img src={qrDataUrl} alt="QR Code" className="w-16 h-16 object-contain" />
              ) : (
                <div className="w-16 h-16 flex items-center justify-center text-emerald-700">
                  <QrCode className="w-8 h-8 animate-pulse" />
                </div>
              )
            ) : (
              <div className="flex justify-center items-center gap-[1.5px] h-12 px-1.5 py-1">
                {[...Array(18)].map((_, i) => (
                  <div
                    key={i}
                    className={`h-full bg-slate-900 ${
                      i % 4 === 0 ? 'w-[2px]' : 'w-[1px]'
                    }`}
                  />
                ))}
              </div>
            )}
            <span className="text-[6.5px] font-bold text-emerald-800 font-mono tracking-wider mt-0.5">
              {student.barcode || student.id}
            </span>
          </div>
        </div>

        {/* Footer */}
        <div className="bg-emerald-900 text-[7px] text-emerald-100 py-1.5 px-3 flex justify-between items-center">
          <span className="truncate pr-2">{schoolAddress}</span>
          <span className="font-bold text-amber-300 shrink-0">AL MISHBAH • RESMI</span>
        </div>
      </div>
    );
  }

  // Portrait Layout (Green Design + Logo Al Mishbah + Foto + Nama + Nomor Induk + Alamat, NO Parent Name)
  return (
    <div className="w-[244px] rounded-2xl overflow-hidden shadow-lg border-2 border-emerald-800 bg-gradient-to-b from-emerald-50 via-white to-green-50 relative flex flex-col justify-between print:shadow-none print:border-emerald-800 print:break-inside-avoid">
      {/* Lanyard Hole Punch Strip */}
      <div className="h-3 bg-emerald-950 flex justify-center items-center">
        <div className="w-10 h-1 rounded-full bg-emerald-200/70" />
      </div>

      {/* Card Header */}
      <div className="bg-gradient-to-r from-emerald-900 via-emerald-800 to-green-800 p-2.5 text-white flex items-center gap-2 border-b-2 border-emerald-400">
        <img
          src={logoSrc}
          alt="Logo Al Mishbah"
          className="w-9 h-9 rounded-full border-2 border-emerald-200 object-cover bg-white shrink-0 shadow-xs"
        />
        <div className="text-left flex-1 min-w-0">
          <div className="text-[10px] font-black tracking-wide leading-tight text-white truncate">
            {schoolName.toUpperCase()}
          </div>
          <div className="text-[7px] font-bold text-emerald-200 leading-tight">
            KARTU TANDA IDENTITAS SISWA
          </div>
          <div className="text-[6.5px] text-emerald-100/80 truncate">
            {schoolNpsn}
          </div>
        </div>
      </div>

      {/* Card Body */}
      <div className="p-3 text-center flex flex-col items-center space-y-2">
        {/* Foto Siswa */}
        <img
          src={student.photoUrl}
          alt={student.name}
          className="w-20 h-24 rounded-xl object-cover border-2 border-emerald-700 bg-white shadow-sm"
        />

        {/* Nama & Nomor Induk */}
        <div className="w-full space-y-1">
          <h4 className="text-xs font-black text-emerald-950 leading-tight line-clamp-2">
            {student.name}
          </h4>
          <div className="bg-emerald-100 border border-emerald-300 rounded-lg px-2 py-1 space-y-0.5">
            <div className="text-[8.5px] font-mono font-extrabold text-emerald-950">
              {student.className}
            </div>
            <div className="text-[7.5px] font-semibold text-emerald-800">
              Nomor Induk: {student.nisn}
            </div>
          </div>
        </div>

        {/* Alamat Siswa (Tanpa Nama Orang Tua) */}
        <div className="w-full bg-white p-2 rounded-xl border border-emerald-200 text-center space-y-0.5 shadow-2xs">
          <div className="text-[7px] font-extrabold uppercase tracking-wider text-emerald-700 flex items-center justify-center gap-1">
            <MapPin className="w-2.5 h-2.5" /> Alamat Siswa
          </div>
          <div className="text-[8px] text-slate-700 leading-snug line-clamp-2">
            {student.address || '-'}
          </div>
        </div>

        {/* QR Code & Barcode Section */}
        <div className="w-full p-1.5 bg-white rounded-xl border border-emerald-200 shadow-2xs flex items-center justify-center gap-2.5">
          {(displayMode === 'qr_and_barcode' || displayMode === 'qr_only') && (
            <div className="shrink-0">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`QR Code ${student.name}`}
                  className="w-16 h-16 object-contain"
                />
              ) : (
                <div className="w-16 h-16 flex items-center justify-center text-emerald-700">
                  <QrCode className="w-8 h-8 animate-pulse" />
                </div>
              )}
            </div>
          )}

          {(displayMode === 'qr_and_barcode' || displayMode === 'barcode_only') && (
            <div className="flex-1 min-w-0 flex flex-col items-center">
              <div className="flex justify-center items-center gap-[1.5px] h-6 px-1.5 bg-white py-0.5 rounded border border-slate-200 w-full">
                {[...Array(20)].map((_, i) => (
                  <div
                    key={i}
                    className={`h-full bg-slate-900 ${
                      i % 5 === 0 ? 'w-[2px]' : i % 2 === 0 ? 'w-[1.5px]' : 'w-[1px]'
                    }`}
                  />
                ))}
              </div>
              <div className="font-mono text-[7.5px] font-bold tracking-wider text-emerald-900 mt-1 truncate">
                {student.barcode || student.id}
              </div>
              <span className="text-[6.5px] font-bold text-emerald-700 tracking-wider">
                SCAN PRESENSI
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Card Footer */}
      <div className="bg-emerald-900 text-[7px] text-emerald-100 py-1.5 px-2.5 flex justify-between items-center">
        <span>{SCHOOL_ASSETS.phone.split('/')[0].trim()}</span>
        <span className="font-bold text-amber-300">GENERASI QUR'ANI</span>
      </div>
    </div>
  );
};
