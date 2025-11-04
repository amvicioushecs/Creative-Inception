/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import React, { useState, useCallback, useEffect, useRef } from 'react';
import { SparklesIcon } from './icons';
import type { StoryboardItemData } from '../App';
import { analyzeStoryboard } from '../services/geminiService';
import Spinner from './Spinner';

interface AiAssistantPanelProps {
  items: StoryboardItemData[];
  onClose: () => void;
  isOpen: boolean;
}

const AiAssistantPanel: React.FC<AiAssistantPanelProps> = ({ items, onClose, isOpen }) => {
  const [prompt, setPrompt] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [response, setResponse] = useState<string>('');
  
  const [position, setPosition] = useState({ x: window.innerWidth - 420, y: 80 });
  const dragInfo = useRef({ isDragging: false, offset: { x: 0, y: 0 } });
  const panelRef = useRef<HTMLDivElement>(null);

  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || items.length === 0) {
      setError('Please enter a prompt and have at least one item on the canvas.');
      return;
    }

    setIsLoading(true);
    setError(null);
    setResponse('');

    try {
        const analysisItems = items.map(({id, type, content}) => ({id, type, content}));
        const result = await analyzeStoryboard(analysisItems, prompt);
        setResponse(result);
    } catch (err) {
        const errorMessage = err instanceof Error ? err.message : 'An unknown error occurred.';
        setError(errorMessage);
        console.error(err);
    } finally {
        setIsLoading(false);
    }
  }, [prompt, items]);
  
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    dragInfo.current = {
      isDragging: true,
      offset: {
        x: e.clientX - position.x,
        y: e.clientY - position.y
      }
    };
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  const handleMouseMove = useCallback((e: MouseEvent) => {
    if (dragInfo.current.isDragging) {
      setPosition({
        x: e.clientX - dragInfo.current.offset.x,
        y: e.clientY - dragInfo.current.offset.y
      });
    }
  }, []);

  const handleMouseUp = useCallback(() => {
    dragInfo.current.isDragging = false;
    window.removeEventListener('mousemove', handleMouseMove);
    window.removeEventListener('mouseup', handleMouseUp);
  }, [handleMouseMove]);
  
  useEffect(() => {
    return () => { // Cleanup listeners if component unmounts while dragging
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
    }
  }, [handleMouseMove, handleMouseUp]);
  
  if (!isOpen) {
    return null;
  }

  return (
    <div
      ref={panelRef}
      className="ai-panel absolute w-[400px] h-[70vh] max-h-[600px] bg-gray-900/80 border border-gray-700/80 backdrop-blur-md flex flex-col animate-fade-in z-40 rounded-xl shadow-2xl"
      style={{ top: position.y, left: position.x }}
    >
        <div
            className="flex items-center justify-between p-4 border-b border-gray-700 cursor-move"
            onMouseDown={handleMouseDown}
        >
            <div className="flex items-center gap-2 pointer-events-none">
                <SparklesIcon className="w-6 h-6 text-blue-400" />
                <h2 className="text-lg font-bold text-white">AI Assistant</h2>
            </div>
            <button onClick={onClose} className="text-gray-400 hover:text-white text-2xl leading-none px-2 rounded-full hover:bg-white/10">&times;</button>
        </div>

        <div className="flex-grow p-4 overflow-y-auto space-y-4">
            {isLoading && (
                <div className="flex flex-col items-center justify-center text-center gap-2 py-8">
                    <Spinner />
                    <p className="text-gray-400">AI is analyzing your canvas...</p>
                </div>
            )}
            {error && (
                <div className="bg-red-500/10 border border-red-500/20 p-3 rounded-lg">
                    <p className="text-sm text-red-300 font-semibold">Error</p>
                    <p className="text-sm text-red-400 mt-1">{error}</p>
                </div>
            )}
            {response && (
                 <div className="bg-blue-500/10 border border-blue-500/20 p-3 rounded-lg">
                    <p className="text-sm text-gray-200 whitespace-pre-wrap">{response}</p>
                </div>
            )}
            {!response && !isLoading && !error && (
                 <div className="text-center text-gray-500 pt-8">
                    <p>Ask the AI to organize scenes, suggest ideas, or write a script based on your canvas.</p>
                </div>
            )}
        </div>

        <form onSubmit={handleSubmit} className="p-4 border-t border-gray-700">
            <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="e.g., 'Organize these scenes into a three-act structure.'"
                className="w-full bg-gray-800 border border-gray-600 text-gray-200 rounded-lg p-3 text-sm focus:ring-2 focus:ring-blue-500 focus:outline-none transition disabled:opacity-50"
                rows={3}
                disabled={isLoading}
            />
            <button
                type="submit"
                className="w-full mt-2 bg-gradient-to-br from-blue-600 to-blue-500 text-white font-bold py-3 px-6 rounded-lg transition-all duration-300 ease-in-out shadow-lg shadow-blue-500/20 hover:shadow-xl hover:shadow-blue-500/40 active:scale-95 disabled:from-blue-800 disabled:shadow-none disabled:cursor-not-allowed"
                disabled={isLoading || !prompt.trim()}
            >
                {isLoading ? 'Thinking...' : 'Analyze Canvas'}
            </button>
        </form>
    </div>
  );
};

export default AiAssistantPanel;
