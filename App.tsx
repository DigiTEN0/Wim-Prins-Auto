
import React, { useState, useCallback, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Header from './components/Header';
import ChatWindow from './components/ChatWindow';
import InputArea from './components/InputArea';
import Suggestions from './components/Suggestions';
import { Message, UserData, Source } from './types';
import { getChatResponse, laadVoorraad } from './services/geminiService';

const App: React.FC = () => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [isTyping, setIsTyping] = useState(false);
  const [laden, setLaden] = useState(true);
  const [isOpen, setIsOpen] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [userData, setUserData] = useState<Partial<UserData>>({});
  const pendingQuery = useRef<string>("");

  useEffect(() => {
    laadVoorraad().finally(() => {
      setLaden(false);
    });

    const savedUser = localStorage.getItem('prins_lead_data');
    if (savedUser) {
      const parsed = JSON.parse(savedUser);
      setUserData(parsed);
      setMessages([{
        id: '1',
        role: 'bot',
        text: `Welkom terug, **${parsed.name}**. Onze showroom in Nunspeet is gevuld met karakter. Waar bent u vandaag naar op zoek?`,
        timestamp: new Date()
      }]);
    } else {
      setMessages([{
        id: '1',
        role: 'bot',
        text: "Welkom bij **Wim Prins**. Wij zijn gespecialiseerd in auto's met een ziel. Hoe kan ik u vandaag adviseren?",
        timestamp: new Date()
      }]);
    }
  }, []);

  const addBotMessage = (text: string, sources?: Source[]) => {
    setMessages(prev => [...prev, { 
      id: Date.now().toString(), 
      role: 'bot', 
      text, 
      timestamp: new Date(),
      sources
    }]);
  };

  const handleFormSubmit = async (data: UserData) => {
    localStorage.setItem('prins_lead_data', JSON.stringify(data));
    setUserData(data);
    setShowForm(false);
    setIsTyping(true);
    try {
      const { text, sources } = await getChatResponse(pendingQuery.current, messages, data);
      addBotMessage(text, sources);
    } catch (err) {
      addBotMessage("Mijn excuses, er trad een fout op bij het verwerken van uw verzoek.");
    } finally {
      setIsTyping(false);
    }
  };

  const sendMessage = useCallback(async (text: string) => {
    if (showForm || !text.trim()) return;
    const userMsg: Message = { id: Date.now().toString(), role: 'user', text, timestamp: new Date() };
    setMessages(prev => [...prev, userMsg]);
    
    if (!userData.name) {
      pendingQuery.current = text;
      setShowForm(true);
      return;
    }

    setIsTyping(true);
    try {
      const { text: responseText, sources } = await getChatResponse(text, messages, userData as UserData);
      addBotMessage(responseText, sources);
    } catch (err) {
      addBotMessage("De verbinding met de collectie is onderbroken.");
    } finally {
      setIsTyping(false);
    }
  }, [messages, userData, showForm]);

  return (
    <div className="fixed inset-0 pointer-events-none flex items-end justify-end p-4 md:p-8 z-[9999999]">
      {/* Overlay verwijderd zoals gevraagd */}
      
      <div className="relative flex flex-col items-end w-full max-w-[450px] pointer-events-none">
        <AnimatePresence mode="wait">
          {isOpen && (
            <motion.div 
              key="chat-window"
              initial={{ y: 20, opacity: 0, scale: 0.98 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 20, opacity: 0, scale: 0.98 }}
              className="pointer-events-auto w-full h-[85vh] max-h-[750px] bg-[#0c0c0c] rounded-[32px] flex flex-col overflow-hidden border border-zinc-800/80 mb-4"
            >
              <Header onClose={() => setIsOpen(false)} />
              <main className="flex-1 flex flex-col overflow-hidden relative">
                <ChatWindow 
                  messages={messages} 
                  isTyping={isTyping} 
                  userName={userData.name} 
                  showForm={showForm}
                  onFormSubmit={handleFormSubmit}
                />
                <div className="mt-auto bg-[#0c0c0c] border-t border-zinc-800/30">
                  {!showForm && <div className="pt-2"><Suggestions onSelect={sendMessage} disabled={isTyping} /></div>}
                  <InputArea onSend={sendMessage} disabled={isTyping || showForm} />
                </div>
              </main>
            </motion.div>
          )}
        </AnimatePresence>

        <motion.button
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          onClick={() => setIsOpen(!isOpen)}
          className="pointer-events-auto h-16 w-16 md:h-20 md:w-20 bg-[#0c0c0c] rounded-full flex items-center justify-center group border-[2px] border-zinc-800 hover:border-[#c9a96e] transition-all relative shrink-0"
        >
          <img 
            src="https://wimprins.nl/assets/uploads/logos/logo-wim-prins.svg" 
            alt="Wim Prins" 
            className="w-8 h-8 object-contain brightness-0 invert opacity-90 relative z-10"
          />
        </motion.button>
      </div>
    </div>
  );
};

export default App;
