import axios from 'axios';
import type { Language } from '../i18n';

// Create the axios instance
export const api = axios.create({
    baseURL: '/api/v1',
    headers: {
        'Content-Type': 'application/json',
    },
});

export interface RoomDto {
    code: number;
    language: Language;
    isPaid: boolean;
    aiEnabled: boolean;
    aiFreeMode: boolean;
    aiGenerationsUsed: number;
    aiGenerationsLimit: number;
}

export interface GenerateAiResponse {
    count: number;
    generationsUsed: number;
    generationsLimit: number;
}

// Home
export const createRoom = async (lang: string = 'ru'): Promise<RoomDto> => {
    const response = await api.post<RoomDto>(`/room?lang=${lang}`);
    return response.data;
};

export const checkRoomExists = async (code: number): Promise<RoomDto | null> => {
    try {
        const response = await api.get<RoomDto>(`/room/${code}`);
        return response.data;
    } catch (error: any) {
        if (error.response && error.response.status === 404) {
            return null;
        }
        throw error;
    }
};

// Room
export const postQuestion = async (code: number, data: { question: string }) => {
    return api.post(`/room/${code}/questions`, data);
};

// Host
export const loadQuestions = async (code: number, params: { size: number, datasetName: string }) => {
    const response = await api.post(`/room/${code}/load`, params);
    return response.data; // Returns count (Int)
};

export const uploadQuestions = async (code: number, file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    const response = await api.post(`/room/${code}/upload`, formData, {
        headers: {
            'Content-Type': 'multipart/form-data'
        }
    });
    return response.data; // Returns string message or count? Controller returns String "Uploaded X questions"
};

// Game
export const getRandomQuestion = async (code: number) => {
    try {
        const response = await api.get(`/room/${code}/questions/random`);
        if (response.status === 204) return null;
        return response.data; // QuestionDto { question: string }
    } catch (error: any) {
        if (error.response && error.response.status === 204) return null;
        throw error;
    }
};

export const getNotShownCount = async (code: number) => {
    const response = await api.get(`/room/${code}/notShownCount`);
    return response.data; // Long/Int
};

export const downloadQuestions = async (code: number) => {
    const response = await api.get(`/room/${code}/questions/download`, {
        responseType: 'blob' // Important for file download
    });
    return response.data; // Blob or text
};

export const payForRoom = async (code: number): Promise<RoomDto> => {
    const response = await api.post<RoomDto>(`/room/${code}/pay`);
    return response.data;
};

export const generateAiQuestions = async (code: number): Promise<GenerateAiResponse> => {
    const response = await api.post<GenerateAiResponse>(`/room/${code}/generate-ai`);
    return response.data;
};
