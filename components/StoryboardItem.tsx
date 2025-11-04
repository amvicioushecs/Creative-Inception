/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import React, { useRef, useEffect } from 'react';
import type { StoryboardItemData } from '../App';
import { DeleteIcon } from './icons';

interface StoryboardItemProps {
  itemData: StoryboardItemData;
  isActive: boolean;
  isConnectionTarget: boolean;
  onSelect: (id: string) => void;
  onUpdate: (id: string, updates: Partial<StoryboardItemData>) => void;
  onDelete: (id: string) => void;
  zoomLevel: number;
  onStartConnection: (id: string) => void;
  onCompleteConnection: (id: string) => void;
  onSetHoveredItem: (id: string | null) => void;
}

type ResizeDirection = 'nw' | 'ne' | 'sw' | 'se';

type DragState = {
    type: 'drag' | 'resize';
    startX: number;
    startY: number;
    startLeft: number;
    startTop: number;
    startWidth?: number;
    startHeight?: number;
    direction?: ResizeDirection;
    aspectRatio?: number;
};


const StoryboardItem: React.FC<StoryboardItemProps> = ({
  itemData,
  isActive,
  isConnectionTarget,
  onSelect,
  onUpdate,
  onDelete,
  zoomLevel,
  onStartConnection,
  onCompleteConnection,
  onSetHoveredItem,
}) => {
  const dragStateRef = useRef<DragState | null>(null);

  // Use refs to hold the latest props for the event listeners, preventing stale closures.
  const onUpdateRef = useRef(onUpdate);
  onUpdateRef.current = onUpdate;
  const zoomLevelRef = useRef(zoomLevel);
  zoomLevelRef.current = zoomLevel;
  const itemDataRef = useRef(itemData);
  itemDataRef.current = itemData;

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!dragStateRef.current) return;

      const state = dragStateRef.current;
      const currentZoom = zoomLevelRef.current;
      const currentItem = itemDataRef.current;
      
      const dx = (e.clientX - state.startX) / currentZoom;
      const dy = (e.clientY - state.startY) / currentZoom;

      if (state.type === 'drag') {
        onUpdateRef.current(currentItem.id, {
          x: state.startLeft + dx,
          y: state.startTop + dy,
        });
      } else if (state.type === 'resize' && state.startWidth && state.startHeight && state.direction) {
        let newWidth = state.startWidth;
        let newHeight = state.startHeight;
        let newX = state.startLeft;
        let newY = state.startTop;

        switch(state.direction) {
            case 'se':
                newWidth = Math.max(50, state.startWidth + dx);
                newHeight = currentItem.type === 'image' && state.aspectRatio ? newWidth / state.aspectRatio : Math.max(50, state.startHeight + dy);
                break;
            case 'sw':
                newWidth = Math.max(50, state.startWidth - dx);
                newHeight = currentItem.type === 'image' && state.aspectRatio ? newWidth / state.aspectRatio : Math.max(50, state.startHeight + dy);
                newX = state.startLeft + (state.startWidth - newWidth);
                break;
            case 'ne':
                newWidth = Math.max(50, state.startWidth + dx);
                newHeight = currentItem.type === 'image' && state.aspectRatio ? newWidth / state.aspectRatio : Math.max(50, state.startHeight - dy);
                newY = state.startTop + (state.startHeight - newHeight);
                break;
            case 'nw':
                newWidth = Math.max(50, state.startWidth - dx);
                newHeight = currentItem.type === 'image' && state.aspectRatio ? newWidth / state.aspectRatio : Math.max(50, state.startHeight - dy);
                newX = state.startLeft + (state.startWidth - newWidth);
                newY = state.startTop + (state.startHeight - newHeight);
                break;
        }
        onUpdateRef.current(currentItem.id, { width: newWidth, height: newHeight, x: newX, y: newY });
      }
    };

    const handleMouseUp = () => {
      dragStateRef.current = null;
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, []); // Empty dependency array means this effect runs only once.

  const handleDragMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    onSelect(itemData.id);
    dragStateRef.current = {
      type: 'drag',
      startX: e.clientX,
      startY: e.clientY,
      startLeft: itemData.x,
      startTop: itemData.y,
    };
  };
  
  const handleResizeMouseDown = (e: React.MouseEvent<HTMLDivElement>, direction: ResizeDirection) => {
    e.stopPropagation();
    onSelect(itemData.id);
    dragStateRef.current = {
        type: 'resize',
        startX: e.clientX,
        startY: e.clientY,
        startLeft: itemData.x,
        startTop: itemData.y,
        startWidth: itemData.width,
        startHeight: itemData.height,
        direction: direction,
        aspectRatio: itemData.width / itemData.height,
    };
  };

  const { type, x, y, width, height, rotation, zIndex, content } = itemData;

  const outlineClass = isConnectionTarget
    ? 'outline outline-4 outline-offset-4 outline-sky-400'
    : isActive
    ? 'outline outline-2 outline-offset-2 outline-blue-500'
    : '';

  return (
    <div
      className={`storyboard-item absolute select-none group transition-all duration-100 ease-in-out ${outlineClass}`}
      style={{
        left: `${x}px`,
        top: `${y}px`,
        width: `${width}px`,
        height: `${height}px`,
        transform: `rotate(${rotation}deg)`,
        zIndex,
        boxShadow: isActive ? '0 10px 20px rgba(0,0,0,0.3)' : '0 5px 15px rgba(0,0,0,0.3)',
      }}
      onMouseDown={type === 'text' ? undefined : handleDragMouseDown}
      onMouseUp={() => onCompleteConnection(itemData.id)}
      onMouseEnter={() => onSetHoveredItem(itemData.id)}
      onMouseLeave={() => onSetHoveredItem(null)}
    >
      {type === 'image' ? (
         <img src={content} className="w-full h-full object-contain pointer-events-none" alt="storyboard item" draggable="false" />
      ) : (
         <textarea
            value={content}
            onChange={(e) => onUpdate(itemData.id, { content: e.target.value })}
            onMouseDown={(e) => { e.stopPropagation(); onSelect(itemData.id); }}
            className="w-full h-full bg-yellow-200 text-black p-4 resize-none border-none outline-none font-sans cursor-text"
            style={{ fontSize: 20 }}
            spellCheck="false"
         />
      )}
     
      {isActive && (
        <>
        {(['nw', 'ne', 'sw', 'se'] as ResizeDirection[]).map(dir => (
             <div
                key={dir}
                onMouseDown={e => handleResizeMouseDown(e, dir)}
                className="absolute w-4 h-4 bg-white border-2 border-blue-500 rounded-full"
                style={{
                    top: dir.includes('n') ? '-8px' : 'auto',
                    bottom: dir.includes('s') ? '-8px' : 'auto',
                    left: dir.includes('w') ? '-8px' : 'auto',
                    right: dir.includes('e') ? '-8px' : 'auto',
                    cursor: `${dir}-resize`
                }}
            />
        ))}
        <button
            onClick={(e) => { e.stopPropagation(); onDelete(itemData.id); }}
            className="absolute -top-3 -right-3 w-7 h-7 bg-red-500 text-white rounded-full flex items-center justify-center shadow-lg hover:bg-red-600 transition-transform hover:scale-110"
            aria-label="Delete item"
        >
            <DeleteIcon className="w-4 h-4" />
        </button>
        <div
            onMouseDown={(e) => { e.stopPropagation(); onStartConnection(itemData.id); }}
            className="absolute top-1/2 -right-3 -translate-y-1/2 w-6 h-6 bg-sky-400 rounded-full border-2 border-white cursor-pointer hover:scale-110 transition-transform flex items-center justify-center"
            title="Drag to connect"
        >
          <div className="w-2 h-2 bg-white rounded-full"></div>
        </div>
        </>
      )}
    </div>
  );
};

export default React.memo(StoryboardItem);