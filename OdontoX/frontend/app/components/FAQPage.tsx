import { useState } from 'react';
import { Link } from 'react-router';
import { OdontoXBrand } from './OdontoXBrand';
import { PublicSupportWidget } from './PublicSupportWidget';

interface FAQ {
  id: string;
  question: string;
  answer: string;
  category: string;
}

export function FAQPage() {
  const [openItem, setOpenItem] = useState("");
  const [supportOpen, setSupportOpen] = useState(false);
  const [supportPrefill, setSupportPrefill] = useState("");

  const faqs: FAQ[] = [
    {
      id: "how-this-work",
      question: "How does OdontoX work?",
      answer: "OdontoX uses advanced artificial intelligence to analyze panoramic dental X-ray images. Simply upload an X-ray, and our AI will identify regions that may require professional attention. The results are then reviewed by qualified dental professionals to ensure accuracy.",
      category: "General"
    },
    {
      id: "accuracy",
      question: "How accurate is the AI analysis?",
      answer: "Our AI model has been trained on thousands of dental X-ray images and achieves high accuracy rates. However, all AI-generated findings are reviewed and validated by qualified dental professionals before being presented to ensure clinical reliability.",
      category: "AI Technology"
    },
    {
      id: "additional-fee",
      question: "Are there any additional fees?",
      answer: "All core features are included in the base subscription. Additional storage for archiving historical X-rays or advanced analytics may incur extra fees. We offer transparent pricing with no hidden costs.",
      category: "Pricing"
    },
    {
      id: "get-app",
      question: "How can I access OdontoX?",
      answer: "OdontoX is a web-based application accessible through any modern browser. No installation is required. Simply visit our platform, create an account, and start analyzing X-rays. Mobile apps for iOS and Android are coming soon.",
      category: "Access"
    },
    {
      id: "supported-formats",
      question: "What image formats are supported?",
      answer: "OdontoX supports all common medical imaging formats including JPEG, PNG, DICOM, and TIFF. We recommend uploading high-resolution images for the best analysis results.",
      category: "Technical"
    },
    {
      id: "data-security",
      question: "How is my data protected?",
      answer: "All uploaded X-ray images and patient data are encrypted during transmission and storage using industry-standard AES-256 encryption. We comply with HIPAA and GDPR regulations to ensure maximum data protection and patient privacy.",
      category: "Security"
    },
    {
      id: "processing-time",
      question: "How long does the analysis take?",
      answer: "Most X-ray analyses are completed within 2-5 minutes. The AI processing typically takes 30-60 seconds, with additional time required for professional dentist review and validation.",
      category: "Process"
    },
    {
      id: "dentist-review",
      question: "Are results reviewed by real dentists?",
      answer: "Yes, absolutely. Every AI-generated analysis is reviewed and validated by qualified dental professionals. Our platform serves as an assistive tool, but human expertise remains essential for final diagnosis and treatment planning.",
      category: "Professional Review"
    },
    {
      id: "features",
      question: "What features does OdontoX offer that others don't?",
      answer: "OdontoX offers AI-assisted analysis with mandatory dentist supervision, secure end-to-end encryption, bilingual support (Arabic & English), visual highlighting of areas of concern, historical case comparison, professional reporting tools, and integrated patient communication.",
      category: "Features"
    },
    {
      id: "languages",
      question: "What languages are supported?",
      answer: "OdontoX currently supports English and Arabic interfaces. We're working on adding more languages including French, Spanish, and German in future updates.",
      category: "Languages"
    },
    {
      id: "who-can-use",
      question: "Who can use OdontoX?",
      answer: "OdontoX is designed for licensed dental professionals including dentists, orthodontists, oral surgeons, and dental clinics. Patients can also access their analysis results through a secure patient portal when shared by their dentist.",
      category: "Users"
    },
    {
      id: "training-required",
      question: "Do I need special training to use OdontoX?",
      answer: "No special training is required. OdontoX features an intuitive interface designed for dental professionals. We provide comprehensive documentation, video tutorials, and customer support to help you get started quickly.",
      category: "Training"
    },
    {
      id: "integration",
      question: "Can OdontoX integrate with my existing practice management software?",
      answer: "Yes, OdontoX offers API integration capabilities with most major dental practice management systems. Contact our technical support team to discuss specific integration requirements for your practice.",
      category: "Integration"
    },
    {
      id: "limitations",
      question: "What are the limitations of AI analysis?",
      answer: "While our AI is highly accurate, it cannot replace professional clinical judgment. The AI may not detect subtle abnormalities or account for patient medical history. All findings must be interpreted by qualified dental professionals in the context of comprehensive patient care.",
      category: "AI Technology"
    },
    {
      id: "patient-reports",
      question: "Can patients receive their own reports?",
      answer: "Yes, dentists can generate patient-friendly reports with visual explanations and share them securely through the platform. This helps improve patient understanding and engagement in their dental care.",
      category: "Reports"
    }
  ];

  const toggleItem = (id: string) => {
    setOpenItem(openItem === id ? "" : id);
  };

  // Group FAQs by category
  const categories = Array.from(new Set(faqs.map(faq => faq.category)));

  return (
    <div className="bg-black min-h-screen">
      {/* Header */}
      <div className="absolute left-[108px] right-[108px] top-[50px]">
        <div className="flex items-center justify-between w-full">
          <OdontoXBrand to="/" className="hover:opacity-80 transition-opacity" />
          <Link 
            to="/" 
            className="font-['Inter'] font-medium text-[16px] text-white hover:text-[#7C86FF] transition-colors flex items-center gap-[8px]"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className="rotate-180">
              <path d="M3.33333 8H12.6667" stroke="currentColor" strokeWidth="1.33333" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M8 3.33333L12.6667 8L8 12.6667" stroke="currentColor" strokeWidth="1.33333" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Back to Home
          </Link>
        </div>
        <div className="h-0 mt-[43px]">
          <div className="border-t border-white w-full" />
        </div>
      </div>

      {/* Main Content */}
      <div className="pt-[200px] px-[108px] pb-[100px]">
        {/* Page Title */}
        <div className="mb-[80px]">
          <h1 className="font-['Inter'] font-bold text-[64px] leading-[1.1] text-white mb-[24px]">
            Frequently Asked Questions
          </h1>
          <p className="font-['Inter'] font-normal text-[24px] text-[rgba(255,255,255,0.65)] leading-[1.45] max-w-[800px]">
            Find answers to common questions about OdontoX AI-assisted dental X-ray analysis platform.
          </p>
        </div>

        {/* FAQ Categories */}
        {categories.map((category) => {
          const categoryFaqs = faqs.filter(faq => faq.category === category);
          
          return (
            <div key={category} className="mb-[60px]">
              {/* Category Title */}
              <h2 className="font-['Inter'] font-bold text-[32px] text-white mb-[32px] pb-[16px] border-b border-[rgba(255,255,255,0.2)]">
                {category}
              </h2>

              {/* FAQs in this category */}
              <div className="space-y-[8px]">
                {categoryFaqs.map((faq) => {
                  const isOpen = openItem === faq.id;
                  
                  return (
                    <div 
                      key={faq.id}
                      className="bg-[rgba(255,255,255,0.03)] rounded-[16px] border border-[rgba(255,255,255,0.1)] hover:border-[rgba(255,255,255,0.2)] transition-all overflow-hidden"
                    >
                      {/* Question Button */}
                      <button
                        className="w-full flex items-center justify-between p-[24px] cursor-pointer hover:bg-[rgba(255,255,255,0.05)] transition-colors text-left"
                        onClick={() => toggleItem(faq.id)}
                      >
                        <p className="font-['Inter'] font-semibold text-[20px] leading-[1.3] text-white pr-[24px]">
                          {faq.question}
                        </p>
                        <div className="size-[24px] flex-shrink-0">
                          {isOpen ? (
                            <svg className="block size-full" fill="none" viewBox="0 0 24 24">
                              <path d="M5 12H19" stroke="white" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
                            </svg>
                          ) : (
                            <svg className="block size-full" fill="none" viewBox="0 0 24 24">
                              <path d="M5 12H19" stroke="white" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
                              <path d="M12 5V19" stroke="white" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" />
                            </svg>
                          )}
                        </div>
                      </button>
                      
                      {/* Answer */}
                      {isOpen && (
                        <div className="px-[24px] pb-[24px] pt-0">
                          <p className="font-['Inter'] font-normal text-[18px] leading-[1.6] text-[rgba(255,255,255,0.75)]">
                            {faq.answer}
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}

        {/* Contact Section */}
        <div className="mt-[100px] bg-gradient-to-br from-[rgba(124,134,255,0.15)] to-[rgba(124,134,255,0.05)] rounded-[32px] p-[48px] border border-[rgba(124,134,255,0.3)]">
          <h3 className="font-['Inter'] font-bold text-[32px] text-white mb-[16px]">
            Still have questions?
          </h3>
          <p className="font-['Inter'] font-normal text-[18px] text-[rgba(255,255,255,0.75)] mb-[32px] leading-[1.6]">
            Our support team is here to help. Contact us for personalized assistance with your dental practice needs.
          </p>
          <div className="flex gap-[16px]">
            <button
              type="button"
              onClick={() => {
                setSupportPrefill("");
                setSupportOpen(true);
              }}
              className="bg-white font-['Inter'] font-bold text-[16px] text-black px-[32px] py-[16px] rounded-[12px] hover:bg-[rgba(255,255,255,0.9)] transition-colors"
            >
              Contact Support
            </button>
            <button
              type="button"
              onClick={() => {
                setSupportPrefill("I'd like to schedule an OdontoX demo.");
                setSupportOpen(true);
              }}
              className="border-2 border-white font-['Inter'] font-bold text-[16px] text-white px-[32px] py-[16px] rounded-[12px] hover:bg-[rgba(255,255,255,0.1)] transition-colors"
            >
              Schedule Demo
            </button>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="border-t border-[rgba(255,255,255,0.2)] px-[108px] py-[48px]">
        <div className="flex items-center justify-between">
          <p className="font-['Inter'] text-[14px] text-[rgba(255,255,255,0.5)]">
            © 2026 OdontoX. All rights reserved.
          </p>
          <div className="flex gap-[32px]">
            <a href="#" className="font-['Inter'] text-[14px] text-[rgba(255,255,255,0.5)] hover:text-white transition-colors">
              Privacy Policy
            </a>
            <a href="#" className="font-['Inter'] text-[14px] text-[rgba(255,255,255,0.5)] hover:text-white transition-colors">
              Terms of Service
            </a>
            <a href="#" className="font-['Inter'] text-[14px] text-[rgba(255,255,255,0.5)] hover:text-white transition-colors">
              Medical Disclaimer
            </a>
          </div>
        </div>
      </div>
      <PublicSupportWidget
        open={supportOpen}
        onOpenChange={setSupportOpen}
        prefillMessage={supportPrefill}
      />
    </div>
  );
}
