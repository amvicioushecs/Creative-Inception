/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import React from 'react';
import { BrushIcon } from './icons';

interface RetouchPanelProps {
    prompt: string;
    onPromptChange: (value: string) => void;
    onGenerate: () => void;
    brushSize: number;
    onBrushSizeChange: (value: number) => void;
    onClearMask: () => void;
    isLoading: boolean;
    isMaskDrawn: boolean;
}

const RetouchPanel: React.FC<RetouchPanelProps> = ({
    prompt,
    onPromptChange,
    onGenerate,
    brushSize,
    onBrushSizeChange,
    onClearMask,
    isLoading,
    isMaskDrawn,
}) => {
  return (
    <div className="w-full bg-gray-800/50 border border-gray-700 rounded-lg p-4 flex flex-col gap-4 animate-fade-in backdrop-blur-sm">
      <div className="flex flex-col md:flex-row md:items-center gap-4">
        <div className="flex-grow">
            <label htmlFor="brush-size" className="flex items-center text-sm font-medium text-gray-400 mb-1">
                <BrushIcon className="w-4 h-4 mr-2" />
                Brush Size: <span className="font-bold text-gray-200 ml-1">{brushSize}px</span>
            </label>
            <input
                id="brush-size"
                type="range"
                min="5"
                max="100"
                step="1"
                value={brushSize}
                onChange={(e) => onBrushSizeChange(parseInt(e.target.value, 10))}
                className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-blue-500 disabled:opacity-50"
                disabled={isLoading}
            />
        </div>
        <button
            onClick={onClearMask}
            disabled={isLoading || !isMaskDrawn}
            className="bg-white/10 hover:bg-white/20 text-gray-200 font-semibold py-2 px-4 rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
            Clear Mask
        </button>
      </div>

      <p className="text-md text-gray-400 text-center">
        Paint over the area you want to edit, then describe your change below.
      </p>

      <form onSubmit={(e) => { e.preventDefault(); onGenerate(); }} className="w-full flex items-center gap-2">
        <input
            type="text"
            value={prompt}
            onChange={(e) => onPromptChange(e.target.value)}
            placeholder={isMaskDrawn ? "e.g., 'change my shirt color to blue'" : "First, paint a mask on the image"}
            className="flex-grow bg-gray-800 border border-gray-700 text-gray-200 rounded-lg p-5 text-lg focus:ring-2 focus:ring-blue-500 focus:outline-none transition w-full disabled:cursor-not-allowed disabled:opacity-60"
            disabled={isLoading || !isMaskDrawn}
        />
        <button 
            type="submit"
            className="bg-gradient-to-br from-blue-600 to-blue-500 text-white font-bold py-5 px-8 text-lg rounded-lg transition-all duration-300 ease-in-out shadow-lg shadow-blue-500/20 hover:shadow-xl hover:shadow-blue-500/40 hover:-translate-y-px active:scale-95 active:shadow-inner disabled:from-blue-800 disabled:to-blue-700 disabled:shadow-none disabled:cursor-not-allowed disabled:transform-none"
            disabled={isLoading || !prompt.trim() || !isMaskDrawn}
        >
            Generate
        </button>
      </form>
    </div>
  );
};

export default RetouchPanel;
