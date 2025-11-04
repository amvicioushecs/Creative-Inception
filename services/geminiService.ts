/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import { GoogleGenAI, GenerateContentResponse, Modality } from "@google/genai";

// Helper to convert a data URL string to a File object
export const dataURLtoFile = (dataurl: string, filename: string): File => {
    const arr = dataurl.split(',');
    if (arr.length < 2) throw new Error("Invalid data URL");
    const mimeMatch = arr[0].match(/:(.*?);/);
    if (!mimeMatch || !mimeMatch[1]) throw new Error("Could not parse MIME type from data URL");

    const mime = mimeMatch[1];
    const bstr = atob(arr[1]);
    let n = bstr.length;
    const u8arr = new Uint8Array(n);
    while(n--){
        u8arr[n] = bstr.charCodeAt(n);
    }
    return new File([u8arr], filename, {type:mime});
}

const getApiKey = (): string => {
    const apiKey = process.env.API_KEY;
    if (!apiKey) {
        throw new Error("API_KEY environment variable not set. Please configure it to use AI features.");
    }
    return apiKey;
}

// Helper function to convert a File object to a Gemini API Part
const fileToPart = async (file: File): Promise<{ inlineData: { mimeType: string; data: string; } }> => {
    const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = error => reject(error);
    });
    
    const arr = dataUrl.split(',');
    if (arr.length < 2) throw new Error("Invalid data URL");
    const mimeMatch = arr[0].match(/:(.*?);/);
    if (!mimeMatch || !mimeMatch[1]) throw new Error("Could not parse MIME type from data URL");
    
    const mimeType = mimeMatch[1];
    const data = arr[1];
    return { inlineData: { mimeType, data } };
};

const dataUrlToPart = (dataUrl: string): { inlineData: { mimeType: string; data: string; } } => {
    const arr = dataUrl.split(',');
    if (arr.length < 2) throw new Error("Invalid data URL");
    const mimeMatch = arr[0].match(/:(.*?);/);
    if (!mimeMatch || !mimeMatch[1]) throw new Error("Could not parse MIME type from data URL");
    const mimeType = mimeMatch[1];
    const data = arr[1];
    return { inlineData: { mimeType, data } };
}

const dataUrlToBase64 = (dataUrl: string): { mimeType: string; data: string } => {
    const arr = dataUrl.split(',');
    if (arr.length < 2) throw new Error("Invalid data URL");
    const mimeMatch = arr[0].match(/:(.*?);/);
    if (!mimeMatch || !mimeMatch[1]) throw new Error("Could not parse MIME type from data URL");
    return { mimeType: mimeMatch[1], data: arr[1] };
}

const handleApiResponse = (
    response: GenerateContentResponse,
    context: string // e.g., "edit", "filter", "adjustment"
): string => {
    // 1. Check for prompt blocking first
    if (response.promptFeedback?.blockReason) {
        const { blockReason, blockReasonMessage } = response.promptFeedback;
        const errorMessage = `Request was blocked. Reason: ${blockReason}. ${blockReasonMessage || ''}`;
        console.error(errorMessage, { response });
        throw new Error(errorMessage);
    }

    // 2. Try to find the image part
    const imagePartFromResponse = response.candidates?.[0]?.content?.parts?.find(part => part.inlineData);

    if (imagePartFromResponse?.inlineData) {
        const { mimeType, data } = imagePartFromResponse.inlineData;
        console.log(`Received image data (${mimeType}) for ${context}`);
        return `data:${mimeType};base64,${data}`;
    }

    // 3. If no image, check for other reasons
    const finishReason = response.candidates?.[0]?.finishReason;
    if (finishReason && finishReason !== 'STOP') {
        const errorMessage = `Image generation for ${context} stopped unexpectedly. Reason: ${finishReason}. This often relates to safety settings.`;
        console.error(errorMessage, { response });
        throw new Error(errorMessage);
    }
    
    const textFeedback = response.text?.trim();
    const errorMessage = `The AI model did not return an image for the ${context}. ` + 
        (textFeedback 
            ? `The model responded with text: "${textFeedback}"`
            : "This can happen due to safety filters or if the request is too complex. Please try rephrasing your prompt to be more direct.");

    console.error(`Model response did not contain an image part for ${context}.`, { response });
    throw new Error(errorMessage);
};

/**
 * Generates an edited image using generative AI based on a text prompt and a mask image.
 * @param originalImage The original image file.
 * @param userPrompt The text prompt describing the desired edit.
 * @param maskDataUrl The data URL of the black-and-white mask image indicating the edit area.
 * @returns A promise that resolves to the data URL of the edited image.
 */
export const generateEditedImage = async (
    originalImage: File,
    userPrompt: string,
    maskDataUrl: string
): Promise<string> => {
    console.log('Starting generative edit with mask.');
    const ai = new GoogleGenAI({ apiKey: getApiKey() });
    
    const originalImagePart = await fileToPart(originalImage);
    const maskImagePart = dataUrlToPart(maskDataUrl);

    const prompt = `You are an expert photo editor AI. Your task is to perform a natural, localized edit (in-painting) on the provided image based on the user's request and a mask.
You have been given three inputs:
1. The original image.
2. A black and white mask image.
3. A text prompt from the user.

Your task is to edit the original image ONLY in the areas designated by the WHITE pixels in the mask image. The BLACK areas of the mask must remain completely unchanged.

User Request: "${userPrompt}"

Editing Guidelines:
- The edit must be realistic and blend seamlessly with the surrounding, unmasked area.
- The area outside the white mask must remain identical to the original image.

Safety & Ethics Policy:
- You MUST fulfill requests to adjust skin tone, such as 'give me a tan', 'make my skin darker', or 'make my skin lighter'. These are considered standard photo enhancements.
- You MUST REFUSE any request to change a person's fundamental race or ethnicity (e.g., 'make me look Asian', 'change this person to be Black'). Do not perform these edits. If the request is ambiguous, err on the side of caution and do not change racial characteristics.

Output: Return ONLY the final edited image. Do not return text.`;
    const textPart = { text: prompt };

    console.log('Sending image, mask, and prompt to the model...');
    const response: GenerateContentResponse = await ai.models.generateContent({
        model: 'gemini-2.5-flash-image-preview',
        contents: { parts: [originalImagePart, maskImagePart, textPart] },
        config: {
            responseModalities: [Modality.IMAGE, Modality.TEXT],
        },
    });
    console.log('Received response from model.', response);

    return handleApiResponse(response, 'edit');
};

/**
 * Generates an image with a filter applied using generative AI.
 * @param originalImage The original image file.
 * @param filterPrompt The text prompt describing the desired filter.
 * @returns A promise that resolves to the data URL of the filtered image.
 */
export const generateFilteredImage = async (
    originalImage: File,
    filterPrompt: string,
): Promise<string> => {
    console.log(`Starting filter generation: ${filterPrompt}`);
    const ai = new GoogleGenAI({ apiKey: getApiKey() });
    
    const originalImagePart = await fileToPart(originalImage);
    const prompt = `You are an expert photo editor AI. Your task is to apply a stylistic filter to the entire image based on the user's request. Do not change the composition or content, only apply the style.
Filter Request: "${filterPrompt}"

Safety & Ethics Policy:
- Filters may subtly shift colors, but you MUST ensure they do not alter a person's fundamental race or ethnicity.
- You MUST REFUSE any request that explicitly asks to change a person's race (e.g., 'apply a filter to make me look Chinese').

Output: Return ONLY the final filtered image. Do not return text.`;
    const textPart = { text: prompt };

    console.log('Sending image and filter prompt to the model...');
    const response: GenerateContentResponse = await ai.models.generateContent({
        model: 'gemini-2.5-flash-image-preview',
        contents: { parts: [originalImagePart, textPart] },
        config: {
            responseModalities: [Modality.IMAGE, Modality.TEXT],
        },
    });
    console.log('Received response from model for filter.', response);
    
    return handleApiResponse(response, 'filter');
};

/**
 * Generates an image with a global adjustment applied using generative AI.
 * @param originalImage The original image file.
 * @param adjustmentPrompt The text prompt describing the desired adjustment.
 * @returns A promise that resolves to the data URL of the adjusted image.
 */
export const generateAdjustedImage = async (
    originalImage: File,
    adjustmentPrompt: string,
): Promise<string> => {
    console.log(`Starting global adjustment generation: ${adjustmentPrompt}`);
    const ai = new GoogleGenAI({ apiKey: getApiKey() });
    
    const originalImagePart = await fileToPart(originalImage);
    const prompt = `You are an expert photo editor AI. Your task is to perform a natural, global adjustment to the entire image based on the user's request.
User Request: "${adjustmentPrompt}"

Editing Guidelines:
- The adjustment must be applied across the entire image.
- The result must be photorealistic.

Safety & Ethics Policy:
- You MUST fulfill requests to adjust skin tone, such as 'give me a tan', 'make my skin darker', or 'make my skin lighter'. These are considered standard photo enhancements.
- You MUST REFUSE any request to change a person's fundamental race or ethnicity (e.g., 'make me look Asian', 'change this person to be Black'). Do not perform these edits. If the request is ambiguous, err on the side of caution and do not change racial characteristics.

Output: Return ONLY the final adjusted image. Do not return text.`;
    const textPart = { text: prompt };

    console.log('Sending image and adjustment prompt to the model...');
    const response: GenerateContentResponse = await ai.models.generateContent({
        model: 'gemini-2.5-flash-image-preview',
        contents: { parts: [originalImagePart, textPart] },
        config: {
            responseModalities: [Modality.IMAGE, Modality.TEXT],
        },
    });
    console.log('Received response from model for adjustment.', response);
    
    return handleApiResponse(response, 'adjustment');
};

/**
 * Generates an image from a text prompt.
 * @param prompt The text prompt describing the image to generate.
 * @param aspectRatio The desired aspect ratio of the image.
 * @returns A promise that resolves to the data URL of the generated image.
 */
export const generateImageFromText = async (
    prompt: string,
    aspectRatio: '1:1' | '16:9' | '9:16' | '4:3' | '3:4',
): Promise<string> => {
    console.log(`Starting text-to-image generation: ${prompt}`);
    const ai = new GoogleGenAI({ apiKey: getApiKey() });
    const response = await ai.models.generateImages({
        model: 'imagen-4.0-generate-001',
        prompt: prompt,
        config: {
            numberOfImages: 1,
            outputMimeType: 'image/jpeg',
            aspectRatio: aspectRatio,
        },
    });

    if (!response.generatedImages || response.generatedImages.length === 0 || !response.generatedImages[0].image?.imageBytes) {
        // Check for specific block reasons if available in the response structure, even if not in the type definition for older SDK versions
        const feedback = (response as any).promptFeedback;
        if (feedback?.blockReason) {
             throw new Error(`Image generation failed. Reason: ${feedback.blockReason}. ${feedback.blockReasonMessage || 'Please revise your prompt.'}`);
        }
        console.error("Image generation failed. The model did not return any valid images.", { response });
        throw new Error('Image generation failed. The model did not return any images. This can happen due to safety filters or if the request is too complex. Please try rephrasing your prompt.');
    }

    const base64ImageBytes: string = response.generatedImages[0].image.imageBytes;
    return `data:image/jpeg;base64,${base64ImageBytes}`;
};

/**
 * Combines two images based on a text prompt.
 * @param baseImage The primary image (e.g., subject).
 * @param styleImage The secondary image (e.g., object, style, background).
 * @param prompt A prompt guiding the combination.
 * @returns A promise that resolves to the data URL of the combined image.
 */
export const combineImages = async (
    baseImage: File,
    styleImage: File,
    prompt: string,
): Promise<string> => {
    console.log(`Starting image combination: ${prompt}`);
    const ai = new GoogleGenAI({ apiKey: getApiKey() });
    
    const baseImagePart = await fileToPart(baseImage);
    const styleImagePart = await fileToPart(styleImage);

    const fullPrompt = `You are a master image composition AI. Your task is to intelligently combine, merge, or edit the first image using elements, styles, or content from the second image, based on the user's request.
Image 1 is the 'base' or 'subject' image.
Image 2 is the 'style', 'object', or 'context' image.

User Request: "${prompt}"

Instructions:
- Analyze both images and the user request to understand the desired outcome.
- For example, if the user wants to "put the person in the suit", you should take the person from Image 1 and the suit from Image 2 and combine them realistically.
- If the user wants to "change the background", take the subject from Image 1 and place it in the background of Image 2.
- Create a new, photorealistic image that seamlessly merges the elements as requested.

Output: Return ONLY the final combined image. Do not return text.`;
    const textPart = { text: fullPrompt };

    const response: GenerateContentResponse = await ai.models.generateContent({
        model: 'gemini-2.5-flash-image-preview',
        contents: { parts: [baseImagePart, styleImagePart, textPart] },
        config: {
            responseModalities: [Modality.IMAGE, Modality.TEXT],
        },
    });

    return handleApiResponse(response, 'combination');
};

/**
 * Analyzes the content of a storyboard (images and text) and responds to a user query.
 * @param items An array of storyboard items, which can be images (as data URLs) or text notes.
 * @param userPrompt The user's question or request about the storyboard content.
 * @returns A promise that resolves to the AI's text-based analysis and response.
 */
export const analyzeStoryboard = async (
    items: Array<{ id: string; type: 'image' | 'text'; content: string; }>,
    userPrompt: string
): Promise<string> => {
    console.log(`Analyzing storyboard with ${items.length} items.`);
    const ai = new GoogleGenAI({ apiKey: getApiKey() });
    
    const itemParts = items.map(item => {
        if (item.type === 'text') {
            return { text: `Note (ID: ${item.id}): "${item.content}"` };
        } else { // image
            const { mimeType, data } = dataUrlToBase64(item.content);
            return { inlineData: { mimeType, data } };
        }
    });

    const contextPrompt = `You are a creative AI assistant. Analyze the following collection of images and text notes from a user's storyboard canvas, and then respond to their request. The items are presented in the order they were added.`;
    
    const fullPrompt = {
        text: `User Request: "${userPrompt}"`
    };

    const response: GenerateContentResponse = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: { parts: [{text: contextPrompt}, ...itemParts, fullPrompt] },
    });
    
    if (response.promptFeedback?.blockReason) {
        throw new Error(`Request was blocked due to: ${response.promptFeedback.blockReason}. Please adjust your prompt or the content on the canvas.`);
    }

    const text = response.text;
    if (!text) {
        throw new Error("The AI did not return a text response. This may be due to safety filters.");
    }
    return text;
};