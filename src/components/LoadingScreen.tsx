import React from 'react';
import { SCHOOL_LOGO_URL, SCHOOL_MOTTO, SCHOOL_NAME } from '../types/smis';

export const LoadingScreen: React.FC<{ message?: string }> = ({
  message = 'Verifying staff credentials and loading school workspace...',
}) => {
  return (
    <div className="min-h-screen bg-[#F6FAF7] flex flex-col items-center justify-center p-6">
      <div className="flex flex-col items-center text-center max-w-sm">
        <div className="h-24 w-24 rounded-full border-2 border-[#118A27]/30 bg-white p-1.5 shadow-sm">
          <img
            src={SCHOOL_LOGO_URL}
            alt={SCHOOL_NAME}
            className="h-full w-full rounded-full object-contain"
          />
        </div>
        <h1 className="mt-5 text-lg font-semibold text-[#0B4217] tracking-tight">
          {SCHOOL_NAME}
        </h1>
        <p className="mt-1 text-xs font-semibold tracking-wider text-[#118A27]">
          {SCHOOL_MOTTO}
        </p>
        <div className="mt-6 h-1 w-48 overflow-hidden rounded-full bg-[#D8E6DC]">
          <div className="h-full w-1/2 rounded-full bg-[#118A27] animate-[pulse_1.2s_ease-in-out_infinite]" />
        </div>
        <p className="mt-3 text-xs text-[#4E6554]">{message}</p>
      </div>
    </div>
  );
};
