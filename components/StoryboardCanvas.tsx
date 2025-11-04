/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import React, { useState, useRef, useCallback, useEffect } from 'react';
import { UploadIcon, PlusIcon, MinusIcon, NoteIcon, SparklesIcon } from './icons';
import StoryboardItem from './StoryboardItem';
import AiAssistantPanel from './AiAssistantPanel';
import type { StoryboardItemData, Connection } from '../App';

const MIN_ZOOM = 0.2;
const MAX_ZOOM = 3;
const ZOOM_SENSITIVITY = 0.001;

interface StoryboardCanvasProps {
    items: StoryboardItemData[];
    connections: Connection[];
    onItemsChange: React.Dispatch<React.SetStateAction<StoryboardItemData[]>>;
    onConnectionsChange: React.Dispatch<React.SetStateAction<Connection[]>>;
}

const StoryboardCanvas: React.FC<StoryboardCanvasProps> = ({ items, connections, onItemsChange, onConnectionsChange }) => {
  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  const [hoveredItemId, setHoveredItemId] = useState<string | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [isAiPanelOpen, setIsAiPanelOpen] = useState(false);
  
  const [connectionDrag, setConnectionDrag] = useState<{ fromId: string, fromX: number, fromY: number, mouseX: number, mouseY: number } | null>(null);
  const [viewState, setViewState] = useState({ pan: { x: 0, y: 0 }, zoom: 1 });
  
  const isPanning = useRef(false);
  const lastPanPoint = useRef({ x: 0, y: 0 });
  const canvasRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const getCanvasCenter = useCallback(() => {
    if (!canvasRef.current) return { x: 0, y: 0 };
    const canvasRect = canvasRef.current.getBoundingClientRect();
    return {
        x: (canvasRect.width / 2 - viewState.pan.x) / viewState.zoom,
        y: (canvasRect.height / 2 - viewState.pan.y) / viewState.zoom
    };
  }, [viewState]);

  const handleAddNote = useCallback(() => {
    const newId = `item-${Date.now()}`;
    const maxZIndex = items.reduce((max, item) => Math.max(max, item.zIndex), 0);
    const center = getCanvasCenter();
    const newItem: StoryboardItemData = {
      id: newId,
      type: 'text',
      content: 'New Note...',
      x: center.x - 150,
      y: center.y - 75,
      width: 300,
      height: 150,
      rotation: 0,
      zIndex: maxZIndex + 1,
    };
    onItemsChange(prev => [...prev, newItem]);
    setActiveItemId(newId);
  }, [items, getCanvasCenter, onItemsChange]);

  const handleAddImage = useCallback((file: File) => {
    if (!file.type.startsWith('image/')) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      const src = e.target?.result as string;
      const img = new Image();
      img.onload = () => {
        const newId = `item-${Date.now()}`;
        const maxZIndex = items.reduce((max, item) => Math.max(max, item.zIndex), 0);
        const center = getCanvasCenter();

        const aspect = img.width / img.height;
        const maxWidth = 500;
        const newWidth = Math.min(img.width, maxWidth);
        const newHeight = newWidth / aspect;

        const newItem: StoryboardItemData = {
          id: newId,
          type: 'image',
          content: src,
          x: center.x - newWidth / 2,
          y: center.y - newHeight / 2,
          width: newWidth,
          height: newHeight,
          rotation: 0,
          zIndex: maxZIndex + 1,
        };
        onItemsChange(prev => [...prev, newItem]);
        setActiveItemId(newId);
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  }, [items, getCanvasCenter, onItemsChange]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleAddImage(e.target.files[0]);
      e.target.value = ''; // Reset input
    }
  };

  const handleUpdateItem = useCallback((id: string, updates: Partial<StoryboardItemData>) => {
    onItemsChange(prev => prev.map(item => (item.id === id ? { ...item, ...updates } : item)));
  }, [onItemsChange]);
  
  const handleSelectItem = useCallback((id: string) => {
    setActiveItemId(id);
    const maxZIndex = items.reduce((max, item) => Math.max(max, item.zIndex), 0);
    if (items.find(item => item.id === id)?.zIndex !== maxZIndex) {
        onItemsChange(prev => prev.map(item => item.id === id ? {...item, zIndex: maxZIndex + 1} : item));
    }
  }, [items, onItemsChange]);


  const handleDeleteItem = useCallback((id: string) => {
    onItemsChange(prev => prev.filter(item => item.id !== id));
    onConnectionsChange(prev => prev.filter(conn => conn.from !== id && conn.to !== id));
    if (activeItemId === id) setActiveItemId(null);
    if (connectionDrag?.fromId === id) setConnectionDrag(null);
  }, [activeItemId, connectionDrag, onItemsChange, onConnectionsChange]);
  
  const handleStartConnection = useCallback((fromId: string) => {
    const fromItem = items.find(item => item.id === fromId);
    if (!fromItem) return;
    const fromX = fromItem.x + fromItem.width; // Start from right edge
    const fromY = fromItem.y + fromItem.height / 2;
    setConnectionDrag({ fromId, fromX, fromY, mouseX: fromX, mouseY: fromY });
  }, [items]);
  
  const handleCompleteConnection = useCallback((toId: string) => {
    if (connectionDrag && toId !== connectionDrag.fromId) {
        onConnectionsChange(prev => [...prev, {from: connectionDrag.fromId, to: toId}]);
    }
    setConnectionDrag(null); // End drag regardless
  }, [connectionDrag, onConnectionsChange]);


  const handleMouseDown = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('.storyboard-item') || (e.target as HTMLElement).closest('.ai-panel')) {
      return;
    }
    setActiveItemId(null);
    isPanning.current = true;
    lastPanPoint.current = { x: e.clientX, y: e.clientY };
    (e.target as HTMLElement).style.cursor = 'grabbing';
  }, []);

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (isPanning.current) {
      const dx = e.clientX - lastPanPoint.current.x;
      const dy = e.clientY - lastPanPoint.current.y;
      setViewState(prev => ({ ...prev, pan: { x: prev.pan.x + dx, y: prev.pan.y + dy } }));
      lastPanPoint.current = { x: e.clientX, y: e.clientY };
    } else if (connectionDrag) {
      const rect = canvasRef.current!.getBoundingClientRect();
      const mouseX = (e.clientX - rect.left - viewState.pan.x) / viewState.zoom;
      const mouseY = (e.clientY - rect.top - viewState.pan.y) / viewState.zoom;
      setConnectionDrag(prev => prev ? {...prev, mouseX, mouseY} : null);
    }
  }, [connectionDrag, viewState.pan, viewState.zoom]);

  const handleMouseUp = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    isPanning.current = false;
    (e.target as HTMLElement).style.cursor = 'grab';
    if(connectionDrag) {
        setConnectionDrag(null);
    }
  }, [connectionDrag]);

  const handleWheel = useCallback((e: React.WheelEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('.ai-panel')) return;
    e.preventDefault();
    const newZoom = viewState.zoom - e.deltaY * ZOOM_SENSITIVITY;
    const clampedZoom = Math.min(Math.max(newZoom, MIN_ZOOM), MAX_ZOOM);

    const rect = canvasRef.current!.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    const newPanX = mouseX - (mouseX - viewState.pan.x) * (clampedZoom / viewState.zoom);
    const newPanY = mouseY - (mouseY - viewState.pan.y) * (clampedZoom / viewState.zoom);

    setViewState({ pan: { x: newPanX, y: newPanY }, zoom: clampedZoom });
  }, [viewState]);

  const zoomTo = (newZoomLevel: number) => {
    setViewState(prev => ({...prev, zoom: Math.min(Math.max(newZoomLevel, MIN_ZOOM), MAX_ZOOM)}));
  };

  const handleDragOver = (e: React.DragEvent) => { e.preventDefault(); setIsDraggingOver(true); };
  const handleDragLeave = (e: React.DragEvent) => { e.preventDefault(); setIsDraggingOver(false); };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) handleAddImage(e.dataTransfer.files[0]);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.key === 'Delete' || e.key === 'Backspace') && activeItemId) handleDeleteItem(activeItemId);
      if (e.key === 'Escape' && connectionDrag) setConnectionDrag(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeItemId, handleDeleteItem, connectionDrag]);

  return (
    <div className="w-full h-[calc(100vh-150px)] flex animate-fade-in relative">
        <div
            ref={canvasRef}
            className="flex-grow h-full relative overflow-hidden bg-gray-900 cursor-grab"
            style={{
                backgroundImage: 'radial-gradient(circle, #444 1px, transparent 1px)',
                backgroundSize: '20px 20px',
            }}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            onWheel={handleWheel}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
        >
            <div
                className="absolute top-0 left-0"
                style={{ 
                transform: `translate(${viewState.pan.x}px, ${viewState.pan.y}px) scale(${viewState.zoom})`,
                transformOrigin: '0 0'
                }}
            >
                <svg className="absolute top-0 left-0 w-full h-full pointer-events-none overflow-visible">
                    <defs>
                        <marker id="arrowhead" markerWidth="10" markerHeight="7" refX="8" refY="3.5" orient="auto" markerUnits="strokeWidth">
                            <polygon points="0 0, 10 3.5, 0 7" fill="#fff" />
                        </marker>
                    </defs>
                    {connections.map((conn, i) => {
                        const fromItem = items.find(item => item.id === conn.from);
                        const toItem = items.find(item => item.id === conn.to);
                        if (!fromItem || !toItem) return null;
                        
                        const fromCenter = { x: fromItem.x + fromItem.width / 2, y: fromItem.y + fromItem.height / 2 };
                        const toCenter = { x: toItem.x + toItem.width / 2, y: toItem.y + toItem.height / 2 };

                        return <line key={i} x1={fromCenter.x} y1={fromCenter.y} x2={toCenter.x} y2={toCenter.y} stroke="#fff" strokeWidth={3 / viewState.zoom} markerEnd="url(#arrowhead)" strokeDasharray={`${5/viewState.zoom}`} />;
                    })}
                    {connectionDrag && (
                        <line 
                            x1={connectionDrag.fromX} 
                            y1={connectionDrag.fromY} 
                            x2={connectionDrag.mouseX} 
                            y2={connectionDrag.mouseY} 
                            stroke="#0ea5e9"
                            strokeWidth={3 / viewState.zoom}
                            strokeDasharray={`${5/viewState.zoom}`}
                            markerEnd="url(#arrowhead)"
                        />
                    )}
                </svg>

                {items.sort((a,b) => a.zIndex - b.zIndex).map(item => (
                <StoryboardItem
                    key={item.id}
                    itemData={item}
                    isActive={item.id === activeItemId}
                    isConnectionTarget={hoveredItemId === item.id && !!connectionDrag && connectionDrag.fromId !== item.id}
                    onSelect={handleSelectItem}
                    onUpdate={handleUpdateItem}
                    onDelete={handleDeleteItem}
                    zoomLevel={viewState.zoom}
                    onStartConnection={handleStartConnection}
                    onCompleteConnection={handleCompleteConnection}
                    onSetHoveredItem={setHoveredItemId}
                />
                ))}
            </div>
            
            {isDraggingOver && (
                <div className="absolute inset-0 bg-blue-500/20 border-4 border-dashed border-blue-400 rounded-2xl flex items-center justify-center pointer-events-none z-50">
                <p className="text-2xl font-bold text-white">Drop to upload</p>
                </div>
            )}

            {/* Toolbar */}
            <div className="absolute top-4 left-4 z-20 flex flex-col gap-2">
                <div className="flex gap-2">
                    <button onClick={() => fileInputRef.current?.click()} className="flex items-center justify-center text-center bg-gray-800/80 border border-gray-700/80 text-white font-semibold py-2 px-4 rounded-lg transition-all duration-200 ease-in-out hover:bg-gray-700 active:scale-95 text-base backdrop-blur-sm"><UploadIcon className="w-5 h-5 mr-2" /> Image</button>
                    <button onClick={handleAddNote} className="flex items-center justify-center text-center bg-gray-800/80 border border-gray-700/80 text-white font-semibold py-2 px-4 rounded-lg transition-all duration-200 ease-in-out hover:bg-gray-700 active:scale-95 text-base backdrop-blur-sm"><NoteIcon className="w-5 h-5 mr-2" /> Note</button>
                </div>
                <div className="flex gap-2">
                    <button onClick={() => setIsAiPanelOpen(true)} className="flex items-center justify-center text-center bg-blue-600 border border-blue-500 text-white font-semibold py-2 px-4 rounded-lg transition-all duration-200 ease-in-out hover:bg-blue-500 active:scale-95 text-base shadow-lg shadow-blue-500/30"><SparklesIcon className="w-5 h-5 mr-2" /> AI Assistant</button>
                </div>
                <input ref={fileInputRef} type="file" className="hidden" accept="image/*" onChange={handleFileSelect} />
            </div>

            {/* Zoom Controls */}
            <div className="absolute bottom-4 right-4 z-20 flex items-center bg-gray-800/80 border border-gray-700/80 rounded-full p-1 backdrop-blur-sm">
                <button onClick={() => zoomTo(viewState.zoom - 0.2)} className="p-2 text-gray-300 hover:text-white hover:bg-white/10 rounded-full transition-colors"><MinusIcon className="w-5 h-5"/></button>
                <span className="px-3 text-sm font-semibold text-gray-300 w-16 text-center">{(viewState.zoom * 100).toFixed(0)}%</span>
                <button onClick={() => zoomTo(viewState.zoom + 0.2)} className="p-2 text-gray-300 hover:text-white hover:bg-white/10 rounded-full transition-colors"><PlusIcon className="w-5 h-5"/></button>
            </div>
        </div>
        <AiAssistantPanel
            items={items}
            isOpen={isAiPanelOpen}
            onClose={() => setIsAiPanelOpen(false)}
        />
    </div>
  );
};

export default StoryboardCanvas;