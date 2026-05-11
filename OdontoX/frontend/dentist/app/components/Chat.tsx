import { useState } from 'react';
import { Send, Upload, Download, Share2 } from 'lucide-react';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

export function Chat() {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: '1',
      role: 'assistant',
      content: 'Hello! I\'m your OdontoX AI Assistant. I can help you with dental-related questions, analyze X-rays, and provide treatment recommendations. How can I assist you today?',
      timestamp: new Date(),
    },
  ]);
  const [input, setInput] = useState('');
  const [uploadedImage, setUploadedImage] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);

  const handleSend = () => {
    if (!input.trim() && !uploadedImage) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: input || 'Uploaded an X-ray image',
      timestamp: new Date(),
    };

    setMessages([...messages, userMessage]);
    setInput('');

    setTimeout(() => {
      const aiResponse: Message = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: uploadedImage
          ? 'I\'ve analyzed the X-ray image. Based on the panoramic view, I can see:\n\n• All permanent teeth appear to be present\n• No obvious cavities or decay visible\n• Bone levels look healthy\n• No signs of impacted wisdom teeth\n• Overall oral health appears good\n\nWould you like me to provide more detailed analysis of any specific area?'
          : 'I understand your question. As an AI assistant, I can help with general dental information, but for specific medical advice, please consult with your dentist. What specific aspect would you like to know more about?',
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, aiResponse]);
      setAnalyzing(false);
    }, 1500);

    if (uploadedImage) {
      setAnalyzing(true);
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setUploadedImage(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleExportPDF = () => {
    alert('Export to PDF functionality would be implemented here');
  };

  const handleShare = () => {
    alert('Share functionality would be implemented here');
  };

  return (
    <div className="h-full flex flex-col p-8">
      <div className="mb-6">
        <h1 className="font-['Inter:Bold',sans-serif] font-bold text-[32px] text-white mb-2">OdontoX AI Assistant</h1>
        <p className="text-white/70 text-[14px]">Ask me anything dental-related or upload an X-ray for analysis</p>
      </div>

      <div className="flex gap-6 flex-1 overflow-hidden">
        <div className="flex-1 flex flex-col bg-[rgba(217,217,217,0.32)] border border-white rounded-[18px] overflow-hidden">
          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            {messages.map((message) => (
              <div
                key={message.id}
                className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[70%] rounded-lg p-4 ${
                    message.role === 'user'
                      ? 'bg-white text-black'
                      : 'bg-white/10 text-white border border-white/30'
                  }`}
                >
                  <p className="text-[14px] leading-relaxed whitespace-pre-wrap">{message.content}</p>
                  <p className="text-[10px] mt-2 opacity-70">
                    {message.timestamp.toLocaleTimeString()}
                  </p>
                </div>
              </div>
            ))}
            {analyzing && (
              <div className="flex justify-start">
                <div className="bg-white/10 text-white border border-white/30 rounded-lg p-4">
                  <p className="text-[14px]">Analyzing X-ray image...</p>
                </div>
              </div>
            )}
          </div>

          <div className="border-t border-white/20 p-4">
            <div className="flex gap-3">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && handleSend()}
                placeholder="Ask me anything dental-related..."
                className="flex-1 bg-white/10 border border-white/50 rounded-lg px-4 py-3 text-white placeholder:text-white/50 focus:outline-none focus:ring-2 focus:ring-white/50"
              />
              <button
                onClick={handleSend}
                disabled={!input.trim() && !uploadedImage}
                className="bg-white text-black px-6 py-3 rounded-lg hover:bg-white/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                <Send size={18} />
              </button>
            </div>
          </div>
        </div>

        <div className="w-[400px] flex flex-col gap-4">
          <div className="bg-[rgba(217,217,217,0.32)] border border-white rounded-[18px] p-6">
            <h3 className="font-['Inter:Bold',sans-serif] text-white text-[18px] mb-4">Upload X-Ray</h3>
            <label className="block cursor-pointer">
              <div className="border-2 border-dashed border-white/50 rounded-lg p-6 text-center hover:bg-white/5 transition-colors">
                {uploadedImage ? (
                  <img src={uploadedImage} alt="Uploaded X-ray" className="w-full h-48 object-cover rounded-lg mb-3" />
                ) : (
                  <div className="py-8">
                    <Upload className="mx-auto mb-3 text-white" size={32} />
                    <p className="text-white/70 text-[14px]">Click to upload your panoramic X-ray image</p>
                  </div>
                )}
              </div>
              <input
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="hidden"
              />
            </label>
            {uploadedImage && (
              <button
                onClick={() => setUploadedImage(null)}
                className="mt-3 w-full px-4 py-2 bg-red-500/20 text-red-300 border border-red-500/50 rounded-lg hover:bg-red-500/30 transition-colors"
              >
                Remove Image
              </button>
            )}
          </div>

          {messages.length > 2 && (
            <div className="bg-[rgba(217,217,217,0.32)] border border-white rounded-[18px] p-6">
              <h3 className="font-['Inter:Bold',sans-serif] text-white text-[18px] mb-4">Actions</h3>
              <div className="space-y-3">
                <button
                  onClick={handleExportPDF}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-white/10 text-white border border-white/50 rounded-lg hover:bg-white/20 transition-colors"
                >
                  <Download size={18} />
                  <span className="font-['Inter:Medium',sans-serif]">Export as PDF</span>
                </button>
                <button
                  onClick={handleShare}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-white/10 text-white border border-white/50 rounded-lg hover:bg-white/20 transition-colors"
                >
                  <Share2 size={18} />
                  <span className="font-['Inter:Medium',sans-serif]">Share with Doctor</span>
                </button>
              </div>
            </div>
          )}

          <div className="bg-[rgba(217,217,217,0.32)] border border-white rounded-[18px] p-6">
            <h3 className="font-['Inter:Bold',sans-serif] text-white text-[18px] mb-4">Quick Questions</h3>
            <div className="space-y-2">
              {[
                'What are the signs of gum disease?',
                'How often should I visit the dentist?',
                'What causes tooth sensitivity?',
                'How can I prevent cavities?',
              ].map((question, idx) => (
                <button
                  key={idx}
                  onClick={() => setInput(question)}
                  className="w-full text-left px-3 py-2 bg-white/10 text-white/80 text-[13px] rounded-lg hover:bg-white/20 transition-colors"
                >
                  {question}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="mt-4 text-center">
        <p className="text-white/50 text-[12px]">
          OdontoX AI assistant is still in its demo state so it can still make mistakes
        </p>
      </div>
    </div>
  );
}
