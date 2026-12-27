import type { LanguageCode, VerdictType } from '../types';

export interface VerdictVoicePack {
  languageName: string;
  nativeLabel: string;
  speechLang: string;
  verdictTitle: Record<VerdictType, string>;
  verdictAction: Record<VerdictType, string>;
  disclaimer: string;
  spokenTemplate: (verdict: VerdictType, batchNo: string, product?: string, ageLabel?: string) => string;
}

export const VOICE_PACKS: Record<LanguageCode, VerdictVoicePack> = {
  en: {
    languageName: 'English',
    nativeLabel: 'EN',
    speechLang: 'en-IN',
    verdictTitle: {
      RECALLED: 'RECALLED — Stop & Quarantine',
      UNVERIFIED: 'UNVERIFIED — Re-check Label',
      NO_ACTIVE_RECALL_FOUND: 'No Active Recall Found',
    },
    verdictAction: {
      RECALLED: 'Do not dispense or consume. Separate all strips from this batch immediately and report the hit.',
      UNVERIFIED: 'The code is unreadable or very close to a recalled batch. Double-check every digit on the strip.',
      NO_ACTIVE_RECALL_FOUND: 'Not found in the current offline index. This is not a guarantee of safety — check expiry and index freshness.',
    },
    disclaimer: 'Never a blind "Safe" — reflects only the signed offline index snapshot.',
    spokenTemplate: (verdict, batchNo, product, ageLabel) => {
      if (verdict === 'RECALLED') {
        return `Warning! Batch ${batchNo}${product ? `, ${product}` : ''} is recalled. Stop dispensing immediately, quarantine stock, and file a report.`;
      }
      if (verdict === 'UNVERIFIED') {
        return `Caution. Batch ${batchNo} could not be verified or closely matches a recalled batch. Please re-check the printed label carefully.`;
      }
      return `No active recall found for batch ${batchNo} in the offline index${ageLabel ? `, last updated ${ageLabel}` : ''}. Please still check expiry date and packaging.`;
    },
  },
  hi: {
    languageName: 'Hindi',
    nativeLabel: 'हिन्दी',
    speechLang: 'hi-IN',
    verdictTitle: {
      RECALLED: 'रिकॉल किया गया — तुरंत रोकें',
      UNVERIFIED: 'असत्यापित — लेबल दोबारा जाँचें',
      NO_ACTIVE_RECALL_FOUND: 'कोई सक्रिय रिकॉल नहीं मिला',
    },
    verdictAction: {
      RECALLED: 'इस बैच की दवा बिल्कुल न दें और न ही लें। इसे तुरंत अलग (क्वारंटीन) रखें और रिपोर्ट दर्ज करें।',
      UNVERIFIED: 'बैच नंबर साफ़ नहीं है या किसी रिकॉल बैच से बहुत मिलता-जुलता है। कृपया स्ट्रिप का हर अक्षर दोबारा जाँचें।',
      NO_ACTIVE_RECALL_FOUND: 'वर्तमान ऑफ़लाइन सूची में यह बैच नहीं मिला। इसका मतलब पूरी तरह सुरक्षित होने की गारंटी नहीं है — डेटा की तारीख़ और एक्सपायरी अवश्य जाँचें।',
    },
    disclaimer: 'यह कभी भी आंख बंद कर "सुरक्षित" नहीं कहता — केवल हस्ताक्षरित ऑफ़लाइन सूची की स्थिति दिखाता है।',
    spokenTemplate: (verdict, batchNo, product, ageLabel) => {
      if (verdict === 'RECALLED') {
        return `चेतावनी! बैच नंबर ${batchNo}${product ? `, ${product}` : ''} रिकॉल सूची में है। इसे तुरंत रोकें, अलग रखें और रिपोर्ट करें।`;
      }
      if (verdict === 'UNVERIFIED') {
        return `सावधान। बैच नंबर ${batchNo} की पुष्टि नहीं हो सकी या यह रिकॉल बैच जैसा दिखता है। कृपया लेबल दोबारा ध्यान से जाँचें।`;
      }
      return `बैच नंबर ${batchNo} के लिए कोई सक्रिय रिकॉल नहीं मिला${ageLabel ? `। डेटा स्थिति: ${ageLabel}` : ''}। फिर भी एक्सपायरी और पैकिंग जाँच लें।`;
    },
  },
  mr: {
    languageName: 'Marathi',
    nativeLabel: 'मराठी',
    speechLang: 'mr-IN',
    verdictTitle: {
      RECALLED: 'रिकॉल केलेला — तात्काळ थांबवा',
      UNVERIFIED: 'असत्यापित — लेबल पुन्हा तपासा',
      NO_ACTIVE_RECALL_FOUND: 'सक्रिय रिकॉल आढळला नाही',
    },
    verdictAction: {
      RECALLED: 'या बॅचचे औषध अजिबात देऊ नका किंवा घेऊ नका. सर्व स्ट्रिप्स तात्काळ वेगळ्या ठेवा आणि रिपोर्ट करा.',
      UNVERIFIED: 'बॅच कोड अस्पष्ट आहे किंवा रिकॉल केलेल्या बॅचशी खूप मिळताजुळता आहे. कृपया स्ट्रिपवरील प्रत्येक अक्षर पुन्हा तपासा.',
      NO_ACTIVE_RECALL_FOUND: 'सध्याच्या ऑफलाइन यादीत हा बॅच आढळला नाही. याचा अर्थ १००% सुरक्षित अशी हमी नाही — डेटाची तारीख आणि एक्सपायरी नक्की तपासा.',
    },
    disclaimer: 'आम्ही कधीही आंधळेपणाने "सुरक्षित" म्हणत नाही — फक्त स्वाक्षरीकृत ऑफलाइन यादीतील स्थिती दाखवतो.',
    spokenTemplate: (verdict, batchNo, product, ageLabel) => {
      if (verdict === 'RECALLED') {
        return `सावधान! बॅच क्रमांक ${batchNo}${product ? `, ${product}` : ''} रिकॉल केलेला आहे. वितरण तात्काळ थांबवा, वेगळा ठेवा आणि रिपोर्ट करा.`;
      }
      if (verdict === 'UNVERIFIED') {
        return `काळजी घ्या. बॅच क्रमांक ${batchNo} सत्यापित होऊ शकला नाही किंवा रिकॉल बॅचसारखा दिसतो. कृपया लेबल पुन्हा तपासा.`;
      }
      return `बॅच क्रमांक ${batchNo} साठी सक्रिय रिकॉल आढळला नाही${ageLabel ? `। डेटा स्थिती: ${ageLabel}` : ''}। तरीही एक्सपायरी तारीख तपासा.`;
    },
  },
};
