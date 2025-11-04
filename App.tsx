/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/


import React, { useState, useCallback, useRef, useEffect } from 'react';
import ReactCrop, { type Crop, type PixelCrop } from 'react-image-crop';
import { generateEditedImage, generateFilteredImage, generateAdjustedImage, dataURLtoFile } from './services/geminiService';
import Header from './components/Header';
import Spinner from './components/Spinner';
import FilterPanel from './components/FilterPanel';
import AdjustmentPanel from './components/AdjustmentPanel';
import CropPanel from './components/CropPanel';
import TextPanel from './components/TextPanel';
import RetouchPanel from './components/RetouchPanel';
import { UndoIcon, RedoIcon, EyeIcon, StoryboardIcon } from './components/icons';
import StartScreen from './components/StartScreen';
import StoryboardCanvas from './components/StoryboardCanvas';

type Tab = 'retouch' | 'text' | 'adjust' | 'filters' | 'crop';
type Mode = 'editor' | 'storyboard';

export interface TextElement {
  id: string;
  text: string;
  fontFamily: string;
  fontSize: number;
  color: string;
  fontWeight: 'normal' | 'bold';
  fontStyle: 'normal' | 'italic';
  x: number;
  y: number;
}

interface DragState {
  id: string;
  offsetX: number; 
  offsetY: number;
}

export interface StoryboardItemData {
  id: string;
  type: 'image' | 'text';
  content: string; // dataURL for images, text content for notes
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  zIndex: number;
}

export interface Connection {
    from: string;
    to: string;
}


const App: React.FC = () => {
  const [history, setHistory] = useState<File[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const [prompt, setPrompt] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>('retouch');
  
  const [crop, setCrop] = useState<Crop>();
  const [completedCrop, setCompletedCrop] = useState<PixelCrop>();
  const [aspect, setAspect] = useState<number | undefined>();
  const [isComparing, setIsComparing] = useState<boolean>(false);
  
  const [textElements, setTextElements] = useState<TextElement[]>([]);
  const [activeTextId, setActiveTextId] = useState<string | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);

  // Retouch Brush State
  const [brushSize, setBrushSize] = useState(40);
  const [isMaskDrawn, setIsMaskDrawn] = useState(false);
  const [brushCursorPosition, setBrushCursorPosition] = useState<{x: number, y: number} | null>(null);
  const isDrawingRef = useRef(false);
  // FIX: Initialize useRef with an argument.
  const lastPointRef = useRef<{x: number, y: number} | undefined>(undefined);

  const [mode, setMode] = useState<Mode>('editor');
  
  // State for Storyboard
  const [storyboardItems, setStoryboardItems] = useState<StoryboardItemData[]>([]);
  const [storyboardConnections, setStoryboardConnections] = useState<Connection[]>([]);


  const imgRef = useRef<HTMLImageElement>(null);
  const maskCanvasRef = useRef<HTMLCanvasElement>(null);
  const imageContainerRef = useRef<HTMLDivElement>(null);

  const currentImage = history[historyIndex] ?? null;
  const originalImage = history[0] ?? null;

  const [currentImageUrl, setCurrentImageUrl] = useState<string | null>(null);
  const [originalImageUrl, setOriginalImageUrl] = useState<string | null>(null);

  // Effect to create and revoke object URLs safely for the current image
  useEffect(() => {
    if (currentImage) {
      const url = URL.createObjectURL(currentImage);
      setCurrentImageUrl(url);
      return () => URL.revokeObjectURL(url);
    } else {
      setCurrentImageUrl(null);
    }
  }, [currentImage]);
  
  // Effect to create and revoke object URLs safely for the original image
  useEffect(() => {
    if (originalImage) {
      const url = URL.createObjectURL(originalImage);
      setOriginalImageUrl(url);
      return () => URL.revokeObjectURL(url);
    } else {
      setOriginalImageUrl(null);
    }
  }, [originalImage]);

  const canUndo = historyIndex > 0;
  const canRedo = historyIndex < history.length - 1;

  const handleClearMask = useCallback(() => {
    const canvas = maskCanvasRef.current;
    if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
    }
    setIsMaskDrawn(false);
  }, []);

  const clearTextState = useCallback(() => {
    setTextElements([]);
    setActiveTextId(null);
  }, []);

  const addImageToHistory = useCallback((newImageFile: File) => {
    const newHistory = history.slice(0, historyIndex + 1);
    newHistory.push(newImageFile);
    setHistory(newHistory);
    setHistoryIndex(newHistory.length - 1);
    // Reset transient states after an action
    setCrop(undefined);
    setCompletedCrop(undefined);
    clearTextState();
    handleClearMask();
  }, [history, historyIndex, clearTextState, handleClearMask]);

  const handleImageUpload = useCallback((file: File) => {
    setError(null);
    setHistory([file]);
    setHistoryIndex(0);
    setActiveTab('retouch');
    setCrop(undefined);
    setCompletedCrop(undefined);
    clearTextState();
    handleClearMask();
  }, [clearTextState, handleClearMask]);

  const handleGenerate = useCallback(async () => {
    if (!currentImage || !isMaskDrawn) {
      setError('Please paint a mask on the image to indicate the edit area.');
      return;
    }
    
    if (!prompt.trim()) {
        setError('Please enter a description for your edit.');
        return;
    }
    
    const maskCanvas = maskCanvasRef.current;
    if (!maskCanvas) {
        setError('Mask canvas not found.');
        return;
    }
    
    // Create a new canvas to generate a pure black and white mask for the AI
    const finalMaskCanvas = document.createElement('canvas');
    finalMaskCanvas.width = maskCanvas.width;
    finalMaskCanvas.height = maskCanvas.height;
    const finalMaskCtx = finalMaskCanvas.getContext('2d');
    if (!finalMaskCtx) {
        setError('Could not create mask for AI.');
        return;
    }
    // Black background
    finalMaskCtx.fillStyle = 'black';
    finalMaskCtx.fillRect(0, 0, finalMaskCanvas.width, finalMaskCanvas.height);
    // Draw the user's mask in white
    finalMaskCtx.globalCompositeOperation = 'source-over';
    finalMaskCtx.drawImage(maskCanvas, 0, 0);
    finalMaskCtx.globalCompositeOperation = 'source-in';
    finalMaskCtx.fillStyle = 'white';
    finalMaskCtx.fillRect(0, 0, finalMaskCanvas.width, finalMaskCanvas.height);

    const maskDataUrl = finalMaskCanvas.toDataURL('image/png');

    setIsLoading(true);
    setError(null);
    
    try {
        const editedImageUrl = await generateEditedImage(currentImage, prompt, maskDataUrl);
        const newImageFile = dataURLtoFile(editedImageUrl, `edited-${Date.now()}.png`);
        addImageToHistory(newImageFile);
    } catch (err) {
        const errorMessage = err instanceof Error ? err.message : 'An unknown error occurred.';
        setError(`Failed to generate the image. ${errorMessage}`);
        console.error(err);
    } finally {
        setIsLoading(false);
    }
  }, [currentImage, prompt, isMaskDrawn, addImageToHistory]);
  
  const handleApplyFilter = useCallback(async (filterPrompt: string) => {
    if (!currentImage) {
      setError('No image loaded to apply a filter to.');
      return;
    }
    
    setIsLoading(true);
    setError(null);
    
    try {
        const filteredImageUrl = await generateFilteredImage(currentImage, filterPrompt);
        const newImageFile = dataURLtoFile(filteredImageUrl, `filtered-${Date.now()}.png`);
        addImageToHistory(newImageFile);
    } catch (err) {
        const errorMessage = err instanceof Error ? err.message : 'An unknown error occurred.';
        setError(`Failed to apply the filter. ${errorMessage}`);
        console.error(err);
    } finally {
        setIsLoading(false);
    }
  }, [currentImage, addImageToHistory]);
  
  const handleApplyAdjustment = useCallback(async (adjustmentPrompt: string) => {
    if (!currentImage) {
      setError('No image loaded to apply an adjustment to.');
      return;
    }
    
    setIsLoading(true);
    setError(null);
    
    try {
        const adjustedImageUrl = await generateAdjustedImage(currentImage, adjustmentPrompt);
        const newImageFile = dataURLtoFile(adjustedImageUrl, `adjusted-${Date.now()}.png`);
        addImageToHistory(newImageFile);
    } catch (err) {
        const errorMessage = err instanceof Error ? err.message : 'An unknown error occurred.';
        setError(`Failed to apply the adjustment. ${errorMessage}`);
        console.error(err);
    } finally {
        setIsLoading(false);
    }
  }, [currentImage, addImageToHistory]);

  const handleApplyCrop = useCallback(() => {
    if (!completedCrop || !imgRef.current) {
        setError('Please select an area to crop.');
        return;
    }

    const image = imgRef.current;
    const canvas = document.createElement('canvas');
    const scaleX = image.naturalWidth / image.width;
    const scaleY = image.naturalHeight / image.height;
    
    canvas.width = completedCrop.width;
    canvas.height = completedCrop.height;
    const ctx = canvas.getContext('2d');

    if (!ctx) {
        setError('Could not process the crop.');
        return;
    }

    const pixelRatio = window.devicePixelRatio || 1;
    canvas.width = completedCrop.width * pixelRatio;
    canvas.height = completedCrop.height * pixelRatio;
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    ctx.imageSmoothingQuality = 'high';

    ctx.drawImage(
      image,
      completedCrop.x * scaleX,
      completedCrop.y * scaleY,
      completedCrop.width * scaleX,
      completedCrop.height * scaleY,
      0,
      0,
      completedCrop.width,
      completedCrop.height,
    );
    
    const croppedImageUrl = canvas.toDataURL('image/png');
    const newImageFile = dataURLtoFile(croppedImageUrl, `cropped-${Date.now()}.png`);
    addImageToHistory(newImageFile);

  }, [completedCrop, addImageToHistory]);

  const handleUndo = useCallback(() => {
    if (canUndo) {
      setHistoryIndex(historyIndex - 1);
      clearTextState();
      handleClearMask();
    }
  }, [canUndo, historyIndex, clearTextState, handleClearMask]);
  
  const handleRedo = useCallback(() => {
    if (canRedo) {
      setHistoryIndex(historyIndex + 1);
      clearTextState();
      handleClearMask();
    }
  }, [canRedo, historyIndex, clearTextState, handleClearMask]);

  const handleReset = useCallback(() => {
    if (history.length > 0) {
      setHistoryIndex(0);
      setError(null);
      clearTextState();
      handleClearMask();
    }
  }, [history, clearTextState, handleClearMask]);

  const handleUploadNew = useCallback(() => {
      setHistory([]);
      setHistoryIndex(-1);
      setError(null);
      setPrompt('');
      clearTextState();
      handleClearMask();
  }, [clearTextState, handleClearMask]);

  const handleDownload = useCallback(() => {
      if (currentImage) {
          const link = document.createElement('a');
          link.href = URL.createObjectURL(currentImage);
          link.download = `edited-${currentImage.name}`;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          URL.revokeObjectURL(link.href);
      }
  }, [currentImage]);

  // Effect to handle resizing of the mask canvas to match the image
  useEffect(() => {
    const img = imgRef.current;
    const canvas = maskCanvasRef.current;
    if (!img || !canvas) return;

    const resizeObserver = new ResizeObserver(() => {
        canvas.width = img.clientWidth;
        canvas.height = img.clientHeight;
    });

    resizeObserver.observe(img);

    return () => resizeObserver.disconnect();
  }, [currentImageUrl]);


  // Drawing Handlers
  const getPoint = (e: MouseEvent | TouchEvent): {x: number, y: number} => {
    const canvas = maskCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
    return {
        x: clientX - rect.left,
        y: clientY - rect.top
    };
  };
  
  const drawLine = (start: {x:number, y:number}, end: {x:number, y:number}) => {
    const ctx = maskCanvasRef.current?.getContext('2d');
    if (!ctx) return;
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.7)';
    ctx.lineWidth = brushSize;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  };

  const handleDrawingStart = (e: React.MouseEvent | React.TouchEvent) => {
    if (activeTab !== 'retouch' || !maskCanvasRef.current) return;
    isDrawingRef.current = true;
    const point = getPoint(e.nativeEvent);
    lastPointRef.current = point;
  };
  
  const handleDrawingMove = (e: React.MouseEvent | React.TouchEvent) => {
    if (activeTab === 'retouch') {
        const point = getPoint(e.nativeEvent);
        setBrushCursorPosition({x: point.x, y: point.y});
    }

    if (!isDrawingRef.current || !lastPointRef.current || activeTab !== 'retouch') return;
    
    const currentPoint = getPoint(e.nativeEvent);
    drawLine(lastPointRef.current, currentPoint);
    lastPointRef.current = currentPoint;
    if(!isMaskDrawn) setIsMaskDrawn(true);
  };
  
  const handleDrawingEnd = () => {
    isDrawingRef.current = false;
    lastPointRef.current = undefined;
  };
  
  // Text Handlers
  const handleAddText = useCallback(() => {
    const newId = `text-${Date.now()}`;
    const newTextElement: TextElement = {
      id: newId,
      text: 'Your Text Here',
      fontFamily: 'Arial',
      fontSize: 48,
      color: '#FFFFFF',
      fontWeight: 'normal',
      fontStyle: 'normal',
      x: 50,
      y: 50,
    };
    setTextElements(prev => [...prev, newTextElement]);
    setActiveTextId(newId);
  }, []);

  const handleUpdateText = useCallback((id: string, updates: Partial<TextElement>) => {
    setTextElements(prev =>
      prev.map(el => (el.id === id ? { ...el, ...updates } : el))
    );
  }, []);

  const handleDeleteText = useCallback((id: string) => {
    setTextElements(prev => prev.filter(el => el.id !== id));
    if (activeTextId === id) {
      setActiveTextId(null);
    }
  }, [activeTextId]);
  
  const handleApplyText = useCallback(() => {
    if (!imgRef.current || textElements.length === 0) {
      return;
    }

    setIsLoading(true);
    setError(null);

    const image = imgRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const ctx = canvas.getContext('2d');

    if (!ctx) {
      setError('Could not process the image for text application.');
      setIsLoading(false);
      return;
    }

    ctx.drawImage(image, 0, 0, image.naturalWidth, image.naturalHeight);

    const scaleX = image.naturalWidth / image.clientWidth;
    const scaleY = image.naturalHeight / image.clientHeight;
    
    textElements.forEach(el => {
      const fontSize = el.fontSize * scaleX;
      ctx.font = `${el.fontStyle} ${el.fontWeight} ${fontSize}px ${el.fontFamily}`;
      ctx.fillStyle = el.color;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(el.text, el.x * scaleX, el.y * scaleY);
    });

    const newImageUrl = canvas.toDataURL('image/png');
    const newImageFile = dataURLtoFile(newImageUrl, `text-applied-${Date.now()}.png`);
    addImageToHistory(newImageFile);
    setIsLoading(false);

  }, [textElements, addImageToHistory]);

  const handleTextMouseDown = (e: React.MouseEvent<HTMLDivElement>, id: string) => {
    if (activeTab !== 'text') return;
    e.preventDefault();
    e.stopPropagation();

    setActiveTextId(id);

    const target = e.currentTarget;
    const containerRect = imageContainerRef.current!.getBoundingClientRect();
    
    const offsetX = e.clientX - containerRect.left - target.offsetLeft;
    const offsetY = e.clientY - containerRect.top - target.offsetTop;

    setDragState({ id, offsetX, offsetY });
  };
  
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!dragState || !imageContainerRef.current) return;

      const containerRect = imageContainerRef.current.getBoundingClientRect();
      let newX = e.clientX - containerRect.left - dragState.offsetX;
      let newY = e.clientY - containerRect.top - dragState.offsetY;
      
      const targetElement = textElements.find(el => el.id === dragState.id);
      if(!targetElement) return;

      const approxWidth = targetElement.text.length * (targetElement.fontSize / 2);
      const approxHeight = targetElement.fontSize;

      newX = Math.max(0, Math.min(newX, containerRect.width - approxWidth));
      newY = Math.max(0, Math.min(newY, containerRect.height - approxHeight));

      handleUpdateText(dragState.id, { x: newX, y: newY });
    };

    const handleMouseUp = () => {
      setDragState(null);
    };

    if (dragState) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [dragState, handleUpdateText, textElements]);
  
  const handleAddToStoryboard = useCallback(() => {
    if (!currentImage) return;
    
    const reader = new FileReader();
    reader.onload = (e) => {
        const src = e.target?.result as string;
        const img = new Image();
        img.onload = () => {
            const newId = `item-${Date.now()}`;
            const maxZIndex = storyboardItems.reduce((max, item) => Math.max(max, item.zIndex), 0);
            
            const aspect = img.width / img.height;
            const maxWidth = 500;
            const newWidth = Math.min(img.width, maxWidth);
            const newHeight = newWidth / aspect;

            const newItem: StoryboardItemData = {
                id: newId,
                type: 'image',
                content: src,
                x: 100 + (storyboardItems.length % 10) * 40,
                y: 100 + (storyboardItems.length % 10) * 40,
                width: newWidth,
                height: newHeight,
                rotation: 0,
                zIndex: maxZIndex + 1,
            };
            setStoryboardItems(prev => [...prev, newItem]);
            setMode('storyboard');
        };
        img.src = src;
    };
    reader.readAsDataURL(currentImage);
  }, [currentImage, storyboardItems]);

  const renderContent = () => {
    if (mode === 'storyboard') {
      return (
        <StoryboardCanvas 
            items={storyboardItems}
            connections={storyboardConnections}
            onItemsChange={setStoryboardItems}
            onConnectionsChange={setStoryboardConnections}
        />
      );
    }

    if (error) {
       return (
           <div className="text-center animate-fade-in bg-red-500/10 border border-red-500/20 p-8 rounded-lg max-w-2xl mx-auto flex flex-col items-center gap-4">
            <h2 className="text-2xl font-bold text-red-300">An Error Occurred</h2>
            <p className="text-md text-red-400">{error}</p>
            <button
                onClick={() => setError(null)}
                className="bg-red-500 hover:bg-red-600 text-white font-bold py-2 px-6 rounded-lg text-md transition-colors"
              >
                Try Again
            </button>
          </div>
        );
    }
    
    if (!currentImageUrl) {
      return <StartScreen onImageUpload={handleImageUpload} />;
    }

    const imageDisplay = (
      <div 
        className="relative" 
        ref={imageContainerRef}
        onMouseDown={handleDrawingStart}
        onMouseMove={handleDrawingMove}
        onMouseUp={handleDrawingEnd}
        onMouseLeave={() => { handleDrawingEnd(); setBrushCursorPosition(null); }}
        onTouchStart={handleDrawingStart}
        onTouchMove={handleDrawingMove}
        onTouchEnd={handleDrawingEnd}
      >
        {originalImageUrl && (
            <img
                key={originalImageUrl}
                src={originalImageUrl}
                alt="Original"
                className="w-full h-auto object-contain max-h-[60vh] rounded-xl pointer-events-none"
            />
        )}
        <img
            ref={imgRef}
            key={currentImageUrl}
            src={currentImageUrl}
            alt="Current"
            className={`absolute top-0 left-0 w-full h-auto object-contain max-h-[60vh] rounded-xl transition-opacity duration-200 ease-in-out ${isComparing ? 'opacity-0' : 'opacity-100'} ${activeTab === 'retouch' ? 'cursor-none' : ''}`}
        />
        <canvas
            ref={maskCanvasRef}
            className={`absolute top-0 left-0 w-full h-full pointer-events-none rounded-xl ${activeTab === 'retouch' ? 'opacity-100' : 'opacity-0'}`}
        />
        {activeTab === 'retouch' && brushCursorPosition && (
             <div 
                className="absolute rounded-full border-2 border-white bg-red-500/30 pointer-events-none -translate-x-1/2 -translate-y-1/2 z-50"
                style={{ 
                    left: brushCursorPosition.x, 
                    top: brushCursorPosition.y,
                    width: brushSize,
                    height: brushSize,
                }}
             />
        )}
        {activeTab === 'text' && textElements.map(el => (
          <div
            key={el.id}
            onMouseDown={e => handleTextMouseDown(e, el.id)}
            onClick={e => {e.stopPropagation(); setActiveTextId(el.id)}}
            className={`absolute select-none cursor-move p-1 border-2 border-dashed transition-colors ${activeTextId === el.id ? 'border-blue-500' : 'border-transparent hover:border-blue-500/50'}`}
            style={{
              left: `${el.x}px`,
              top: `${el.y}px`,
              fontFamily: el.fontFamily,
              fontSize: `${el.fontSize}px`,
              color: el.color,
              fontWeight: el.fontWeight,
              fontStyle: el.fontStyle,
              whiteSpace: 'pre-wrap',
              lineHeight: 1,
            }}
          >
            {el.text}
          </div>
        ))}
      </div>
    );
    
    const cropImageElement = (
      <img 
        ref={imgRef}
        key={`crop-${currentImageUrl}`}
        src={currentImageUrl} 
        alt="Crop this image"
        className="w-full h-auto object-contain max-h-[60vh] rounded-xl"
      />
    );


    return (
      <div className="w-full max-w-4xl mx-auto flex flex-col items-center gap-6 animate-fade-in">
        <div 
          className="relative w-full shadow-2xl rounded-xl overflow-hidden bg-black/20"
          onClick={() => activeTab === 'text' && setActiveTextId(null)}
        >
            {isLoading && (
                <div className="absolute inset-0 bg-black/70 z-30 flex flex-col items-center justify-center gap-4 animate-fade-in">
                    <Spinner />
                    <p className="text-gray-300">AI is working its magic...</p>
                </div>
            )}
            
            {activeTab === 'crop' ? (
              <ReactCrop 
                crop={crop} 
                onChange={c => setCrop(c)} 
                onComplete={c => setCompletedCrop(c)}
                aspect={aspect}
                className="max-h-[60vh]"
              >
                {cropImageElement}
              </ReactCrop>
            ) : imageDisplay }

            {canUndo && (
              <button 
                  onMouseDown={() => setIsComparing(true)}
                  onMouseUp={() => setIsComparing(false)}
                  onMouseLeave={() => setIsComparing(false)}
                  onTouchStart={() => setIsComparing(true)}
                  onTouchEnd={() => setIsComparing(false)}
                  className="absolute top-4 right-4 z-20 flex items-center justify-center text-center bg-black/50 border border-white/20 text-gray-200 font-semibold py-2 px-4 rounded-full transition-all duration-200 ease-in-out hover:bg-black/70 hover:border-white/30 active:scale-95 text-sm backdrop-blur-sm"
                  aria-label="Press and hold to see original image"
              >
                  <EyeIcon className="w-5 h-5 mr-2" />
                  Compare
              </button>
            )}
        </div>
        
        <div className="w-full bg-gray-800/80 border border-gray-700/80 rounded-lg p-2 flex items-center justify-center gap-2 backdrop-blur-sm">
            {(['retouch', 'text', 'crop', 'adjust', 'filters'] as Tab[]).map(tab => (
                 <button
                    key={tab}
                    onClick={() => setActiveTab(tab)}
                    className={`w-full capitalize font-semibold py-3 px-5 rounded-md transition-all duration-200 text-base ${
                        activeTab === tab 
                        ? 'bg-gradient-to-br from-blue-500 to-cyan-400 text-white shadow-lg shadow-cyan-500/40' 
                        : 'text-gray-300 hover:text-white hover:bg-white/10'
                    }`}
                >
                    {tab}
                </button>
            ))}
        </div>
        
        <div className="w-full">
            {activeTab === 'retouch' && (
                <RetouchPanel
                    prompt={prompt}
                    onPromptChange={setPrompt}
                    onGenerate={handleGenerate}
                    brushSize={brushSize}
                    onBrushSizeChange={setBrushSize}
                    onClearMask={handleClearMask}
                    isLoading={isLoading}
                    isMaskDrawn={isMaskDrawn}
                />
            )}
            {activeTab === 'text' && (
              <TextPanel 
                activeElement={textElements.find(el => el.id === activeTextId) ?? null}
                onAddText={handleAddText}
                onUpdateText={handleUpdateText}
                onDeleteText={handleDeleteText}
                onApplyText={handleApplyText}
                isLoading={isLoading}
              />
            )}
            {activeTab === 'crop' && <CropPanel onApplyCrop={handleApplyCrop} onSetAspect={setAspect} isLoading={isLoading} isCropping={!!completedCrop?.width && completedCrop.width > 0} />}
            {activeTab === 'adjust' && <AdjustmentPanel onApplyAdjustment={handleApplyAdjustment} isLoading={isLoading} />}
            {activeTab === 'filters' && <FilterPanel onApplyFilter={handleApplyFilter} isLoading={isLoading} />}
        </div>
        
        <div className="flex flex-wrap items-center justify-center gap-3 mt-6">
            <button 
                onClick={handleUndo}
                disabled={!canUndo}
                className="flex items-center justify-center text-center bg-white/10 border border-white/20 text-gray-200 font-semibold py-3 px-5 rounded-md transition-all duration-200 ease-in-out hover:bg-white/20 hover:border-white/30 active:scale-95 text-base disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-white/5"
                aria-label="Undo last action"
            >
                <UndoIcon className="w-5 h-5 mr-2" />
                Undo
            </button>
            <button 
                onClick={handleRedo}
                disabled={!canRedo}
                className="flex items-center justify-center text-center bg-white/10 border border-white/20 text-gray-200 font-semibold py-3 px-5 rounded-md transition-all duration-200 ease-in-out hover:bg-white/20 hover:border-white/30 active:scale-95 text-base disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-white/5"
                aria-label="Redo last action"
            >
                <RedoIcon className="w-5 h-5 mr-2" />
                Redo
            </button>
            
            <div className="h-6 w-px bg-gray-600 mx-1 hidden sm:block"></div>

            <button 
                onClick={handleReset}
                disabled={!canUndo}
                className="text-center bg-transparent border border-white/20 text-gray-200 font-semibold py-3 px-5 rounded-md transition-all duration-200 ease-in-out hover:bg-white/10 hover:border-white/30 active:scale-95 text-base disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-transparent"
              >
                Reset
            </button>
            <button 
                onClick={handleUploadNew}
                className="text-center bg-white/10 border border-white/20 text-gray-200 font-semibold py-3 px-5 rounded-md transition-all duration-200 ease-in-out hover:bg-white/20 hover:border-white/30 active:scale-95 text-base"
            >
                Upload New
            </button>
            
            <div className="ml-auto flex items-center gap-3">
                 <button 
                    onClick={handleAddToStoryboard}
                    className="flex items-center justify-center text-center bg-purple-600 border border-purple-500 text-white font-bold py-3 px-5 rounded-md transition-all duration-300 ease-in-out shadow-lg shadow-purple-500/20 hover:shadow-xl hover:shadow-purple-500/40 hover:-translate-y-px active:scale-95 active:shadow-inner text-base"
                >
                    <StoryboardIcon className="w-5 h-5 mr-2" />
                    Add to Storyboard
                </button>
                <button 
                    onClick={handleDownload}
                    className="flex items-center justify-center bg-gradient-to-br from-green-600 to-green-500 text-white font-bold py-3 px-5 rounded-md transition-all duration-300 ease-in-out shadow-lg shadow-green-500/20 hover:shadow-xl hover:shadow-green-500/40 hover:-translate-y-px active:scale-95 active:shadow-inner text-base"
                >
                    Download Image
                </button>
            </div>
        </div>
      </div>
    );
  };
  
  return (
    <div className="min-h-screen text-gray-100 flex flex-col">
      <Header mode={mode} onSetMode={setMode} />
      <main className={`flex-grow w-full max-w-[1600px] mx-auto p-4 md:p-8 flex flex-col ${mode === 'editor' && currentImage ? 'items-start' : 'items-center'} ${mode === 'editor' ? 'justify-start' : 'justify-center'}`}>
        {renderContent()}
      </main>
    </div>
  );
};

export default App;
