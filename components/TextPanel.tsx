/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import React from 'react';
import type { TextElement } from '../App';

interface TextPanelProps {
  activeElement: TextElement | null;
  onAddText: () => void;
  onUpdateText: (id: string, updates: Partial<TextElement>) => void;
  onDeleteText: (id: string) => void;
  onApplyText: () => void;
  isLoading: boolean;
}

const FONT_FACES = ['Arial', 'Verdana', 'Georgia', 'Times New Roman', 'Courier New', 'Impact', 'Comic Sans MS'];

const TextPanel: React.FC<TextPanelProps> = ({
  activeElement,
  onAddText,
  onUpdateText,
  onDeleteText,
  onApplyText,
  isLoading,
}) => {

  const handleUpdate = (updates: Partial<TextElement>) => {
    if (activeElement) {
      onUpdateText(activeElement.id, updates);
    }
  };

  const renderEditor = () => {
    if (!activeElement) {
      return (
        <div className="text-center text-gray-400 flex items-center justify-center h-full">
          <p>Select a text layer to edit, or add a new one.</p>
        </div>
      );
    }

    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
        <div className="md:col-span-2">
            <label htmlFor="text-input" className="block text-sm font-medium text-gray-400 mb-1">Text Content</label>
            <textarea
                id="text-input"
                value={activeElement.text}
                onChange={(e) => handleUpdate({ text: e.target.value })}
                className="w-full bg-gray-900 border border-gray-600 text-gray-200 rounded-lg p-2 focus:ring-2 focus:ring-blue-500 focus:outline-none transition text-base"
                rows={2}
            />
        </div>

        <div>
            <label htmlFor="font-family" className="block text-sm font-medium text-gray-400 mb-1">Font Family</label>
            <select
                id="font-family"
                value={activeElement.fontFamily}
                onChange={(e) => handleUpdate({ fontFamily: e.target.value })}
                className="w-full bg-gray-900 border border-gray-600 text-gray-200 rounded-lg p-2 focus:ring-2 focus:ring-blue-500 focus:outline-none transition text-base"
            >
                {FONT_FACES.map(font => <option key={font} value={font}>{font}</option>)}
            </select>
        </div>
        
        <div className="flex flex-col">
            <label htmlFor="font-size" className="block text-sm font-medium text-gray-400 mb-1">
                Font Size: <span className="font-bold text-gray-200">{activeElement.fontSize}px</span>
            </label>
            <input
                id="font-size"
                type="range"
                min="10"
                max="200"
                step="1"
                value={activeElement.fontSize}
                onChange={(e) => handleUpdate({ fontSize: parseInt(e.target.value, 10) })}
                className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-blue-500"
            />
        </div>

        <div className="md:col-span-2 flex items-center justify-between gap-4">
             <div className="flex items-center gap-2">
                <button
                    onClick={() => handleUpdate({ fontWeight: activeElement.fontWeight === 'bold' ? 'normal' : 'bold' })}
                    className={`px-4 py-2 rounded-md text-base font-bold transition-colors ${activeElement.fontWeight === 'bold' ? 'bg-blue-500 text-white' : 'bg-white/10 text-gray-200 hover:bg-white/20'}`}
                    aria-pressed={activeElement.fontWeight === 'bold'}
                >B</button>
                <button
                    onClick={() => handleUpdate({ fontStyle: activeElement.fontStyle === 'italic' ? 'normal' : 'italic' })}
                    className={`px-4 py-2 rounded-md text-base font-semibold italic transition-colors ${activeElement.fontStyle === 'italic' ? 'bg-blue-500 text-white' : 'bg-white/10 text-gray-200 hover:bg-white/20'}`}
                     aria-pressed={activeElement.fontStyle === 'italic'}
                >I</button>
            </div>
            
            <div className="flex items-center gap-2">
                <label htmlFor="font-color" className="text-sm font-medium text-gray-400">Color:</label>
                <input
                    id="font-color"
                    type="color"
                    value={activeElement.color}
                    onChange={(e) => handleUpdate({ color: e.target.value })}
                    className="w-10 h-10 p-1 bg-transparent border-none rounded-lg cursor-pointer"
                />
            </div>

            <button
                onClick={() => onDeleteText(activeElement.id)}
                className="bg-red-500/20 hover:bg-red-500/40 text-red-300 font-semibold py-2 px-4 rounded-md transition-colors"
            >
                Delete
            </button>
        </div>
      </div>
    );
  };

  return (
    <div className="w-full bg-gray-800/50 border border-gray-700 rounded-lg p-4 flex flex-col gap-4 animate-fade-in backdrop-blur-sm">
      <div className="flex justify-between items-center">
        <h3 className="text-lg font-semibold text-gray-300">Text Tool</h3>
        <button
            onClick={onAddText}
            disabled={isLoading}
            className="bg-white/10 hover:bg-white/20 text-gray-200 font-semibold py-2 px-4 rounded-md transition-colors disabled:opacity-50"
        >
            + Add Text
        </button>
      </div>

      <div className="min-h-[180px] p-4 bg-black/20 rounded-lg">
          {renderEditor()}
      </div>

      <button
        onClick={onApplyText}
        disabled={isLoading}
        className="w-full bg-gradient-to-br from-green-600 to-green-500 text-white font-bold py-4 px-6 rounded-lg transition-all duration-300 ease-in-out shadow-lg shadow-green-500/20 hover:shadow-xl hover:shadow-green-500/40 hover:-translate-y-px active:scale-95 active:shadow-inner text-base disabled:from-green-800 disabled:to-green-700 disabled:shadow-none disabled:cursor-not-allowed disabled:transform-none"
      >
        Apply Text to Image
      </button>
    </div>
  );
};

export default TextPanel;
