const websiteFacts = {
  product:
    "OdontoX is an AI-assisted dental platform for panoramic X-ray analysis, patient guidance, dentist review, reports, treatment planning, and secure messaging.",
  ai:
    "Users can upload a panoramic dental X-ray, receive AI-assisted findings, review an annotated output, download a PDF report, and continue asking follow-up questions in chat.",
  auth:
    "Patients can sign up with email and password. Dentist accounts are intended to be created by admins. The platform is also being prepared for Google sign-in and additional security flows.",
  support:
    "OdontoX includes two support experiences: a public website helper for visitors before login, and authenticated customer care tickets for logged-in users.",
  privacy:
    "The platform is designed around privacy controls, terms acceptance, secure storage, and dentist-reviewed AI output rather than fully autonomous diagnosis.",
  roles:
    "The main roles are patient, dentist, and admin. Patients upload X-rays and receive guided results. Dentists review and manage cases. Admins manage accounts and system-level controls.",
};

const buildWelcomePayload = () => ({
  type: "support_welcome",
  text: "Welcome to OdontoX. I can help you understand the website, features, signup flow, and how the AI X-ray analysis works before you log in.",
  suggested_topics: [
    "What is OdontoX?",
    "How does the AI X-ray analysis work?",
    "How do I sign up?",
    "What can dentists do on the platform?",
    "How does customer care work?",
  ],
});

const matchIntent = (message) => {
  const value = message.toLowerCase();

  if (value.includes("sign up") || value.includes("signup") || value.includes("register") || value.includes("login")) {
    return "auth";
  }

  if (value.includes("x-ray") || value.includes("xray") || value.includes("ai") || value.includes("model") || value.includes("analysis")) {
    return "ai";
  }

  if (value.includes("dentist") || value.includes("doctor") || value.includes("admin") || value.includes("role")) {
    return "roles";
  }

  if (value.includes("privacy") || value.includes("secure") || value.includes("hipaa") || value.includes("gdpr")) {
    return "privacy";
  }

  if (value.includes("support") || value.includes("customer care") || value.includes("help")) {
    return "support";
  }

  if (value.includes("what is") || value.includes("about") || value.includes("website") || value.includes("odontox")) {
    return "product";
  }

  return "general";
};

const generateWebsiteAssistantReply = async ({ message, history = [] }) => {
  const intent = matchIntent(message);

  if (intent === "general") {
    const contextHint =
      history.length > 0
        ? "If you want, ask me about signup, AI analysis, dentist features, privacy, or customer care."
        : "You can ask me about signup, AI X-ray analysis, dentist features, privacy, or customer care.";

    return {
      type: "text",
      text: `${websiteFacts.product} ${contextHint}`,
    };
  }

  return {
    type: "text",
    text: websiteFacts[intent],
  };
};

module.exports = {
  buildWelcomePayload,
  generateWebsiteAssistantReply,
};
