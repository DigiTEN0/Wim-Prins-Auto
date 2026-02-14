
import { GoogleGenAI } from "@google/genai";
import { Message, UserData, Source } from "../types";
import { STOCK } from "../constants";

export async function laadVoorraad(): Promise<void> {
  const proxies = [
    "https://api.allorigins.win/raw?url=",
    "https://corsproxy.io/?",
    "https://api.codetabs.com/v1/proxy?quest="
  ];
  
  const targetUrl = "https://wimprins.nl/vehicles.json?task=inventory&rid=10&world=all&page=1&limit=999";

  for (const proxy of proxies) {
    try {
      const response = await fetch(proxy + encodeURIComponent(targetUrl));
      if (!response.ok) continue;
      
      const data = await response.json();
      const inventory = data.inventory || (data.contents ? JSON.parse(data.contents).inventory : null);
      
      if (!inventory || !Array.isArray(inventory)) continue;

      const parser = new DOMParser();
      const gevonden = inventory
        .map((html: string) => {
          const doc = parser.parseFromString(html, "text/html");
          const a = doc.querySelector("a");
          const href = a?.getAttribute("href") || "";
          if (!href || href.length < 5) return null;

          const specs: Record<string, string> = {};
          doc.querySelectorAll('dt').forEach(dt => {
            const dd = dt.nextElementSibling;
            if (dd) specs[dt.textContent?.trim() || ''] = dd.textContent?.trim() || '';
          });

          const alleText = doc.body.textContent || "";
          const prijsMatch = alleText.match(/€\s*[\d\.,]+/);

          return {
            id: href.split("-").pop() || Math.random().toString(),
            brand: (doc.querySelector("h2, h3")?.textContent || "").split(" ")[0],
            model: (doc.querySelector("h2, h3")?.textContent || "").split(" ").slice(1).join(" "),
            year: parseInt(specs['Bouwjaar'] || "0"),
            price: prijsMatch ? prijsMatch[0].replace(/\s/g, "") : "Op aanvraag",
            mileage: specs['KM-stand'] || "",
            power: specs['Vermogen'] || "", 
            fuel: "", color: specs['Kleur'] || "",
            displacement: "", cylinders: "",
            url: "https://wimprins.nl" + href,
            imageUrl: doc.querySelector("img")?.src?.replace("http://localhost", "https://wimprins.nl") || "",
            description: ""
          };
        })
        .filter(Boolean);

      if (gevonden.length > 0) {
        STOCK.length = 0;
        STOCK.push(...gevonden);
        console.log("Showroom voorraad succesvol gesynchroniseerd.");
        return; 
      }
    } catch (e) {
      console.warn("Proxy switch...");
    }
  }
}

export async function getChatResponse(
  userMessage: string, 
  history: Message[], 
  userData?: UserData
): Promise<{ text: string, sources?: Source[] }> {
  try {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

    // Stuur de top 150 auto's mee voor maximale keuzevrijheid
    const voorraadContext = STOCK.slice(0, 150).map(a =>
      `${a.brand} ${a.model} (${a.year}) | Prijs: ${a.price} | ID: ${a.id}`
    ).join("\n");

    const systemInstruction = `Je bent de Senior Verkoopadviseur bij Autobedrijf Wim Prins in Nunspeet. 
    Klant: ${userData?.name || 'Gewaardeerde gast'}.

    JOUW OPDRACHT:
    - Reageer DIRECT en ZAKELIJK. Geen "Hoe kan ik u helpen?". Begin meteen met de expertise.
    - Je bent een expert in Italiaanse volbloeden (Ferrari, Alfa, Maserati) en exclusieve sportwagens.
    - Gebruik ENKEL de onderstaande voorraadlijst. Als een auto er niet in staat, hebben we hem niet.
    - Bij ELKE auto die je noemt, MOET je eindigen met: [CAR_IDS: id1, id2]. Dit is CRUCIAAL voor de weergave van foto's.
    - Toon passie voor techniek: praat over de beleving, de motor en de staat van de auto.

    VOORRAADLIJST WIM PRINS:
    ${voorraadContext}

    Locatie: Galvaniweg 1, Nunspeet. Wees de beste adviseur die de klant ooit heeft gesproken.`;

    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: [
        ...history.slice(-4).map(m => ({ 
          role: m.role === 'user' ? 'user' : 'model' as any, 
          parts: [{ text: m.text }] 
        })),
        { role: 'user' as any, parts: [{ text: userMessage }] }
      ],
      config: { 
        systemInstruction,
        temperature: 0.2, // Zeer laag voor maximale feitelijke juistheid
        thinkingConfig: { thinkingBudget: 0 }
      }
    });

    return { text: response.text || "Onze excuses, de digitale showroom is tijdelijk niet bereikbaar." };
  } catch (err) {
    return { text: "Mijn excuses, er is een technische storing. Neemt u gerust telefonisch contact met ons op." };
  }
}
