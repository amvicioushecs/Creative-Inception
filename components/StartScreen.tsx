/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import React, { useState } from 'react';
import { UploadIcon, TextIcon, CombineIcon } from './icons';
import { generateImageFromText, combineImages, dataURLtoFile } from '../services/geminiService';
import Spinner from './Spinner';

interface StartScreenProps {
  onImageUpload: (file: File) => void;
}

type Tab = 'edit' | 'text' | 'combine';
type AspectRatio = '1:1' | '16:9' | '9:16' | '4:3' | '3:4';

// A simple, self-contained image uploader component for the "Combine" tab
const ImageUploader: React.FC<{
  label: string;
  onFileChange: (file: File | null) => void;
  id: string;
}> = ({ label, onFileChange, id }) => {
  const [preview, setPreview] = useState<string | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  const handleFileChange = (files: FileList | null) => {
    const file = files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
      onFileChange(file);
    }
  };

  return (
    <div className="w-full">
      <label htmlFor={id} className="block text-sm font-medium text-gray-400 mb-1">{label}</label>
      <div
        className={`relative flex justify-center items-center w-full h-48 bg-black/20 rounded-lg border-2 transition-all duration-200 ${isDraggingOver ? 'border-dashed border-blue-400' : 'border-gray-700/50 hover:border-gray-600'}`}
        onDragOver={(e) => { e.preventDefault(); setIsDraggingOver(true); }}
        onDragLeave={() => setIsDraggingOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDraggingOver(false);
          handleFileChange(e.dataTransfer.files);
        }}
      >
        {preview ? (
          <img src={preview} alt="Preview" className="object-contain h-full w-full rounded-md p-1" />
        ) : (
          <div className="text-center text-gray-500">
            <UploadIcon className="w-8 h-8 mx-auto mb-2" />
            <p>Drag & drop or click</p>
          </div>
        )}
        <input id={id} type="file" className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" accept="image/*" onChange={(e) => handleFileChange(e.target.files)} />
      </div>
    </div>
  );
};

const StartScreen: React.FC<StartScreenProps> = ({ onImageUpload }) => {
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>('edit');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // State for Text-to-Image
  const [textPrompt, setTextPrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('1:1');
  
  // State for Image-to-Image
  const [baseImage, setBaseImage] = useState<File | null>(null);
  const [styleImage, setStyleImage] = useState<File | null>(null);
  const [combinePrompt, setCombinePrompt] = useState('');

  const handleFileSelect = (files: FileList | null) => {
    if (files && files[0]) {
      onImageUpload(files[0]);
    }
  };
  
  const handleTextToImage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!textPrompt.trim()) {
      setError('Please enter a prompt to generate an image.');
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const imageUrl = await generateImageFromText(textPrompt, aspectRatio);
      const file = dataURLtoFile(imageUrl, 'generated-image.jpeg');
      onImageUpload(file);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'An unknown error occurred.';
      setError(`Failed to generate image. ${errorMessage}`);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCombineImages = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!baseImage || !styleImage) {
      setError('Please upload both a base and a style image.');
      return;
    }
     if (!combinePrompt.trim()) {
      setError('Please describe how to combine the images.');
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const imageUrl = await combineImages(baseImage, styleImage, combinePrompt);
      const file = dataURLtoFile(imageUrl, 'combined-image.png');
      onImageUpload(file);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'An unknown error occurred.';
      setError(`Failed to combine images. ${errorMessage}`);
    } finally {
      setIsLoading(false);
    }
  };

  const TABS: { id: Tab, name: string, icon: React.FC<{className?: string}> }[] = [
    { id: 'edit', name: 'Edit Photo', icon: UploadIcon },
    { id: 'text', name: 'Create with Text', icon: TextIcon },
    { id: 'combine', name: 'Combine Images', icon: CombineIcon },
  ];

  return (
    <div className="w-full max-w-3xl mx-auto text-center p-4 md:p-8 animate-fade-in relative">
      {isLoading && (
        <div className="absolute inset-0 bg-black/80 z-30 flex flex-col items-center justify-center gap-4 animate-fade-in rounded-2xl backdrop-blur-sm">
          <Spinner />
          <p className="text-gray-300">AI is creating your image...</p>
        </div>
      )}

      <h1 className="text-5xl font-extrabold tracking-tight text-gray-100 sm:text-6xl">
        Creative Inception
      </h1>
      <p className="max-w-2xl mx-auto mt-4 text-lg text-gray-400 md:text-xl">
        The AI-powered creative suite. Edit, create, and combine images with simple instructions.
      </p>

      <div className="mt-8 w-full bg-gray-800/80 border border-gray-700/80 rounded-lg p-2 flex items-center justify-center gap-2 backdrop-blur-sm">
        {TABS.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`w-full flex items-center justify-center gap-2 capitalize font-semibold py-3 px-5 rounded-md transition-all duration-200 text-base ${
              activeTab === tab.id
                ? 'bg-gradient-to-br from-blue-500 to-cyan-400 text-white shadow-lg shadow-cyan-500/40'
                : 'text-gray-300 hover:text-white hover:bg-white/10'
            }`}
          >
            <tab.icon className="w-5 h-5" />
            {tab.name}
          </button>
        ))}
      </div>
      
      {error && (
         <div className="mt-4 text-center animate-fade-in bg-red-500/10 border border-red-500/20 p-4 rounded-lg flex items-center justify-between gap-4">
          <p className="text-md text-red-400">{error}</p>
          <button
              onClick={() => setError(null)}
              className="bg-red-500/20 hover:bg-red-600/40 text-white font-bold py-1 px-3 rounded-md text-sm transition-colors"
            >
              Dismiss
          </button>
        </div>
      )}

      <div className="mt-4">
        {activeTab === 'edit' && (
          <div
            className={`w-full text-center p-8 transition-all duration-300 rounded-2xl border-2 bg-black/20 ${isDraggingOver ? 'border-dashed border-blue-400 bg-blue-500/10' : 'border-gray-700/50'}`}
            onDragOver={(e) => { e.preventDefault(); setIsDraggingOver(true); }}
            onDragLeave={() => setIsDraggingOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingOver(false);
              handleFileSelect(e.dataTransfer.files);
            }}
          >
            <div className="flex flex-col items-center gap-4">
              <label htmlFor="image-upload-start" className="relative inline-flex items-center justify-center px-10 py-5 text-xl font-bold text-white bg-blue-600 rounded-full cursor-pointer group hover:bg-blue-500 transition-colors">
                <UploadIcon className="w-6 h-6 mr-3 transition-transform duration-500 ease-in-out group-hover:rotate-[360deg] group-hover:scale-110" />
                Upload an Image
              </label>
              <input id="image-upload-start" type="file" className="hidden" accept="image/*" onChange={(e) => handleFileSelect(e.target.files)} />
              <p className="text-sm text-gray-500">or drag and drop a file</p>
            </div>
          </div>
        )}

        {activeTab === 'text' && (
           <form onSubmit={handleTextToImage} className="w-full p-6 bg-black/20 rounded-lg border border-gray-700/50 flex flex-col gap-4">
              <textarea
                value={textPrompt}
                onChange={(e) => setTextPrompt(e.target.value)}
                placeholder="e.g., A cinematic shot of a raccoon in a library, reading a book, soft lighting"
                className="flex-grow bg-gray-800 border border-gray-600 text-gray-200 rounded-lg p-4 focus:ring-2 focus:ring-blue-500 focus:outline-none transition w-full disabled:cursor-not-allowed disabled:opacity-60 text-base min-h-[120px]"
                disabled={isLoading}
              />
              <div className="flex flex-col sm:flex-row items-center gap-4">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-gray-400">Aspect Ratio:</span>
                  {(['1:1', '16:9', '9:16', '4:3', '3:4'] as AspectRatio[]).map(ar => (
                    <button
                      key={ar}
                      type="button"
                      onClick={() => setAspectRatio(ar)}
                      disabled={isLoading}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all duration-200 active:scale-95 disabled:opacity-50 ${aspectRatio === ar ? 'bg-blue-500 text-white' : 'bg-white/10 hover:bg-white/20 text-gray-200'}`}
                    >
                      {ar}
                    </button>
                  ))}
                </div>
                 <button type="submit" className="w-full sm:w-auto sm:ml-auto bg-gradient-to-br from-green-600 to-green-500 text-white font-bold py-3 px-8 text-lg rounded-lg transition-all duration-300 ease-in-out shadow-lg shadow-green-500/20 hover:shadow-xl hover:shadow-green-500/40 hover:-translate-y-px active:scale-95 active:shadow-inner disabled:from-green-800 disabled:to-green-700 disabled:shadow-none disabled:cursor-not-allowed disabled:transform-none" disabled={isLoading || !textPrompt.trim()}>
                  Generate
                </button>
              </div>
           </form>
        )}
        
        {activeTab === 'combine' && (
           <form onSubmit={handleCombineImages} className="w-full p-6 bg-black/20 rounded-lg border border-gray-700/50 flex flex-col gap-4">
              <div className="flex flex-col md:flex-row gap-4">
                <ImageUploader id="base-image-upload" label="Base Image (e.g., a person)" onFileChange={setBaseImage} />
                <ImageUploader id="style-image-upload" label="Style or Object Image (e.g., a suit)" onFileChange={setStyleImage} />
              </div>
              <input
                type="text"
                value={combinePrompt}
                onChange={(e) => setCombinePrompt(e.target.value)}
                placeholder="Describe the combination (e.g., 'Put the person in the suit')"
                className="flex-grow bg-gray-800 border border-gray-600 text-gray-200 rounded-lg p-4 focus:ring-2 focus:ring-blue-500 focus:outline-none transition w-full disabled:cursor-not-allowed disabled:opacity-60 text-base"
                disabled={isLoading}
              />
               <button type="submit" className="bg-gradient-to-br from-green-600 to-green-500 text-white font-bold py-4 px-6 text-lg rounded-lg transition-all duration-300 ease-in-out shadow-lg shadow-green-500/20 hover:shadow-xl hover:shadow-green-500/40 hover:-translate-y-px active:scale-95 active:shadow-inner disabled:from-green-800 disabled:to-green-700 disabled:shadow-none disabled:cursor-not-allowed disabled:transform-none" disabled={isLoading || !baseImage || !styleImage || !combinePrompt.trim()}>
                Generate Combination
              </button>
           </form>
        )}
      </div>

    </div>
  );
};

export default StartScreen;