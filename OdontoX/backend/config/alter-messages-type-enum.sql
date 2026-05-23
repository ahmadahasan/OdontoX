ALTER TABLE messages
  MODIFY type ENUM(
    'text',
    'image',
    'ai_result',
    'xray_upload',
    'analysis_report',
    'analysis_export',
    'xray_recommendations',
    'doctor_ai_analysis',
    'support_welcome'
  ) NULL DEFAULT 'text';
