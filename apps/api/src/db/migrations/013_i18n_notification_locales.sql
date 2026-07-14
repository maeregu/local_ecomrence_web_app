-- Phase 11 DoD: localized notification templates (en/ti/am) for email, sms, push, in_app

-- Remove EN-copy locale rows so we can re-seed translated content
DELETE FROM notification_templates WHERE locale IN ('ti', 'am');

-- English in_app + push templates (extend coverage)
INSERT INTO notification_templates (slug, channel, locale, subject_template, body_template, html_template, is_active) VALUES
  ('welcome', 'in_app', 'en', 'Welcome', 'Welcome to Mekelle Market, {{name}}!', NULL, true),
  ('welcome', 'push', 'en', 'Welcome', 'Welcome to Mekelle Market!', NULL, true),
  ('order_confirmation', 'in_app', 'en', 'Order confirmed', 'Order {{orderNumber}} totaling {{total}} ETB has been placed.', NULL, true),
  ('order_confirmation', 'push', 'en', 'Order confirmed', 'Order {{orderNumber}} confirmed.', NULL, true),
  ('order_shipped', 'in_app', 'en', 'Order shipped', 'Order {{orderNumber}} is on the way.', NULL, true),
  ('order_shipped', 'push', 'en', 'Order shipped', 'Order {{orderNumber}} shipped.', NULL, true),
  ('order_delivered', 'in_app', 'en', 'Order delivered', 'Order {{orderNumber}} has been delivered.', NULL, true),
  ('order_delivered', 'push', 'en', 'Order delivered', 'Order {{orderNumber}} delivered.', NULL, true),
  ('order_update', 'in_app', 'en', 'Order update', 'Order {{orderNumber}} is now {{status}}.', NULL, true),
  ('order_update', 'email', 'en', 'Order {{orderNumber}} update', 'Your order {{orderNumber}} is now {{status}}.', '<p>Your order <strong>{{orderNumber}}</strong> is now {{status}}.</p>', true),
  ('order_update', 'push', 'en', 'Order update', 'Order {{orderNumber}}: {{status}}', NULL, true),
  ('security_otp', 'in_app', 'en', 'Verification code', 'Your code is {{code}}. Expires in 10 minutes.', NULL, true),
  ('security_otp', 'email', 'en', 'Your verification code', 'Your Mekelle Market verification code is {{code}}. Expires in 10 minutes.', '<p>Your code: <strong>{{code}}</strong></p>', true),
  ('security_otp', 'push', 'en', 'Verification code', 'Code: {{code}}', NULL, true),
  ('password_reset', 'in_app', 'en', 'Password reset', 'Use code {{code}} to reset your password.', NULL, true),
  ('password_reset', 'sms', 'en', NULL, 'Mekelle Market reset code: {{code}}', NULL, true),
  ('password_reset', 'push', 'en', 'Password reset', 'Reset code: {{code}}', NULL, true),
  ('vendor_approval', 'in_app', 'en', 'Store approved', 'Your store {{storeName}} has been approved.', NULL, true),
  ('vendor_approval', 'sms', 'en', NULL, 'Mekelle Market: store {{storeName}} approved.', NULL, true),
  ('vendor_approval', 'push', 'en', 'Store approved', '{{storeName}} approved.', NULL, true),
  ('payment_receipt', 'email', 'en', 'Payment receipt {{orderNumber}}', 'We received {{amount}} ETB for order {{orderNumber}}.', '<p>Payment of {{amount}} ETB for {{orderNumber}} received.</p>', true),
  ('payment_receipt', 'in_app', 'en', 'Payment received', 'Payment of {{amount}} ETB for order {{orderNumber}} received.', NULL, true),
  ('payment_receipt', 'sms', 'en', NULL, 'Mekelle Market: paid {{amount}} ETB for {{orderNumber}}.', NULL, true),
  ('payment_receipt', 'push', 'en', 'Payment received', '{{amount}} ETB paid for {{orderNumber}}.', NULL, true)
ON CONFLICT (slug, channel, locale) DO UPDATE SET
  subject_template = EXCLUDED.subject_template,
  body_template = EXCLUDED.body_template,
  html_template = EXCLUDED.html_template,
  is_active = true;

-- Tigrinya templates
INSERT INTO notification_templates (slug, channel, locale, subject_template, body_template, html_template, is_active) VALUES
  ('welcome', 'email', 'ti', 'እንቋዕ ናብ መቐለ ገበያ መጻእካ', 'ሰላም {{name}}፣ እንቋዕ ናብ መቐለ ገበያ ብደሓን መጻእካ!', '<p>ሰላም <strong>{{name}}</strong>፣ እንቋዕ ናብ መቐለ ገበያ!</p>', true),
  ('welcome', 'in_app', 'ti', 'እንቋዕ ብደሓን መጻእካ', 'እንቋዕ ናብ መቐለ ገበያ፣ {{name}}!', NULL, true),
  ('welcome', 'push', 'ti', 'እንቋዕ ብደሓን መጻእካ', 'እንቋዕ ናብ መቐለ ገበያ!', NULL, true),
  ('order_confirmation', 'email', 'ti', 'ትእዛዝ {{orderNumber}} ተረጋጊጹ', 'ትእዛዝካ {{orderNumber}} ብድምር {{total}} ብር ተታሒዙ።', '<p>ትእዛዝ <strong>{{orderNumber}}</strong> ብድምር {{total}} ብር ተታሒዙ።</p>', true),
  ('order_confirmation', 'in_app', 'ti', 'ትእዛዝ ተረጋጊጹ', 'ትእዛዝ {{orderNumber}} ብድምር {{total}} ብር ተታሒዙ።', NULL, true),
  ('order_confirmation', 'sms', 'ti', NULL, 'መቐለ ገበያ: ትእዛዝ {{orderNumber}} ተረጋጊጹ።', NULL, true),
  ('order_confirmation', 'push', 'ti', 'ትእዛዝ ተረጋጊጹ', 'ትእዛዝ {{orderNumber}} ተረጋጊጹ።', NULL, true),
  ('order_shipped', 'email', 'ti', 'ትእዛዝ {{orderNumber}} ተላኢኹ', 'ትእዛዝካ {{orderNumber}} ኣብ መንገዲ ኣሎ።', '<p>ትእዛዝ <strong>{{orderNumber}}</strong> ኣብ መንገዲ ኣሎ።</p>', true),
  ('order_shipped', 'in_app', 'ti', 'ትእዛዝ ተላኢኹ', 'ትእዛዝ {{orderNumber}} ኣብ መንገዲ ኣሎ።', NULL, true),
  ('order_shipped', 'sms', 'ti', NULL, 'መቐለ ገበያ: ትእዛዝ {{orderNumber}} ተላኢኹ።', NULL, true),
  ('order_shipped', 'push', 'ti', 'ትእዛዝ ተላኢኹ', 'ትእዛዝ {{orderNumber}} ተላኢኹ።', NULL, true),
  ('order_delivered', 'email', 'ti', 'ትእዛዝ {{orderNumber}} ተረኺቡ', 'ትእዛዝካ {{orderNumber}} ተረኺቡ።', '<p>ትእዛዝ <strong>{{orderNumber}}</strong> ተረኺቡ።</p>', true),
  ('order_delivered', 'in_app', 'ti', 'ትእዛዝ ተረኺቡ', 'ትእዛዝ {{orderNumber}} ተረኺቡ።', NULL, true),
  ('order_delivered', 'sms', 'ti', NULL, 'መቐለ ገበያ: ትእዛዝ {{orderNumber}} ተረኺቡ።', NULL, true),
  ('order_delivered', 'push', 'ti', 'ትእዛዝ ተረኺቡ', 'ትእዛዝ {{orderNumber}} ተረኺቡ።', NULL, true),
  ('order_update', 'email', 'ti', 'ኣሐድሳ ትእዛዝ {{orderNumber}}', 'ትእዛዝካ {{orderNumber}} ሕጂ {{status}} እዩ።', '<p>ትእዛዝ <strong>{{orderNumber}}</strong> ሕጂ {{status}} እዩ።</p>', true),
  ('order_update', 'in_app', 'ti', 'ኣሐድሳ ትእዛዝ', 'ትእዛዝ {{orderNumber}} ሕጂ {{status}} እዩ።', NULL, true),
  ('order_update', 'sms', 'ti', NULL, 'መቐለ ገበያ: ትእዛዝ {{orderNumber}} ሕጂ {{status}}።', NULL, true),
  ('order_update', 'push', 'ti', 'ኣሐድሳ ትእዛዝ', 'ትእዛዝ {{orderNumber}}: {{status}}', NULL, true),
  ('password_reset', 'email', 'ti', 'መሕለፊ ቃል ዳግመ ምድላው', 'መሕለፊ ቃልካ ንምድላው እዚ ኮድ ተጠቐም: {{code}}', '<p>ኮድ: <strong>{{code}}</strong></p>', true),
  ('password_reset', 'in_app', 'ti', 'መሕለፊ ቃል ዳግመ ምድላው', 'መሕለፊ ቃል ንምድላው ኮድ {{code}} ተጠቐም።', NULL, true),
  ('password_reset', 'sms', 'ti', NULL, 'መቐለ ገበያ መሕለፊ ኮድ: {{code}}', NULL, true),
  ('password_reset', 'push', 'ti', 'መሕለፊ ቃል', 'ኮድ: {{code}}', NULL, true),
  ('security_otp', 'email', 'ti', 'ናይ ምርግጋጽ ኮድካ', 'ናይ መቐለ ገበያ ኮድ: {{code}}. ኣብ 10 ደቒቕ ይኣውት።', '<p>ኮድ: <strong>{{code}}</strong></p>', true),
  ('security_otp', 'in_app', 'ti', 'ኮድ ምርግጋጽ', 'ኮድካ {{code}} እዩ። ኣብ 10 ደቒቕ ይኣውት።', NULL, true),
  ('security_otp', 'sms', 'ti', NULL, 'መቐለ ገበያ ኮድ: {{code}}. ኣብ 10 ደቒቕ ይኣውት።', NULL, true),
  ('security_otp', 'push', 'ti', 'ኮድ ምርግጋጽ', 'ኮድ: {{code}}', NULL, true),
  ('security_alert', 'email', 'ti', 'መጠንቀቕታ ድሕነት', '{{message}}', '<p>{{message}}</p>', true),
  ('vendor_approval', 'email', 'ti', 'ድኳን ተረጋጊጹ', 'ናይ ሻጢ ድኳንካ {{storeName}} ተረጋጊጹ።', '<p>ድኳንካ <strong>{{storeName}}</strong> ተረጋጊጹ።</p>', true),
  ('vendor_approval', 'in_app', 'ti', 'ድኳን ተረጋጊጹ', 'ድኳንካ {{storeName}} ተረጋጊጹ።', NULL, true),
  ('vendor_approval', 'sms', 'ti', NULL, 'መቐለ ገበያ: ድኳን {{storeName}} ተረጋጊጹ።', NULL, true),
  ('vendor_approval', 'push', 'ti', 'ድኳን ተረጋጊጹ', '{{storeName}} ተረጋጊጹ።', NULL, true),
  ('promotion', 'email', 'ti', '{{title}}', '{{message}}', '<p>{{message}}</p>', true),
  ('payment_receipt', 'email', 'ti', 'ርሲት ክፍሊት {{orderNumber}}', 'ንትእዛዝ {{orderNumber}} {{amount}} ብር ተቐቢልና።', '<p>{{amount}} ብር ን {{orderNumber}} ተቐቢልና።</p>', true),
  ('payment_receipt', 'in_app', 'ti', 'ክፍሊት ተቐቢሉ', 'ንትእዛዝ {{orderNumber}} {{amount}} ብር ተቐቢልና።', NULL, true),
  ('payment_receipt', 'sms', 'ti', NULL, 'መቐለ ገበያ: {{amount}} ብር ን {{orderNumber}} ተኸፊሉ።', NULL, true),
  ('payment_receipt', 'push', 'ti', 'ክፍሊት ተቐቢሉ', '{{amount}} ብር ን {{orderNumber}}።', NULL, true)
ON CONFLICT (slug, channel, locale) DO UPDATE SET
  subject_template = EXCLUDED.subject_template,
  body_template = EXCLUDED.body_template,
  html_template = EXCLUDED.html_template,
  is_active = true;

-- Amharic templates
INSERT INTO notification_templates (slug, channel, locale, subject_template, body_template, html_template, is_active) VALUES
  ('welcome', 'email', 'am', 'እንኳን ወደ የመቀለ ገበያ በደህና መጡ', 'ሰላም {{name}}፣ እንኳን ወደ የመቀለ ገበያ በደህና መጡ!', '<p>ሰላም <strong>{{name}}</strong>፣ እንኳን ወደ የመቀለ ገበያ መጡ!</p>', true),
  ('welcome', 'in_app', 'am', 'እንኳን በደህና መጡ', 'እንኳን ወደ የመቀለ ገበያ፣ {{name}}!', NULL, true),
  ('welcome', 'push', 'am', 'እንኳን በደህና መጡ', 'እንኳን ወደ የመቀለ ገበያ!', NULL, true),
  ('order_confirmation', 'email', 'am', 'ትዕዛዝ {{orderNumber}} ተረጋግጧል', 'ትዕዛዝዎ {{orderNumber}} በጠቅላላ {{total}} ብር ተቀምጧል።', '<p>ትዕዛዝ <strong>{{orderNumber}}</strong> በጠቅላላ {{total}} ብር ተቀምጧል።</p>', true),
  ('order_confirmation', 'in_app', 'am', 'ትዕዛዝ ተረጋግጧል', 'ትዕዛዝ {{orderNumber}} በጠቅላላ {{total}} ብር ተቀምጧል።', NULL, true),
  ('order_confirmation', 'sms', 'am', NULL, 'የመቀለ ገበያ: ትዕዛዝ {{orderNumber}} ተረጋግጧል።', NULL, true),
  ('order_confirmation', 'push', 'am', 'ትዕዛዝ ተረጋግጧል', 'ትዕዛዝ {{orderNumber}} ተረጋግጧል።', NULL, true),
  ('order_shipped', 'email', 'am', 'ትዕዛዝ {{orderNumber}} ተልኳል', 'ትዕዛዝዎ {{orderNumber}} በመንገድ ላይ ነው።', '<p>ትዕዛዝ <strong>{{orderNumber}}</strong> በመንገድ ላይ ነው።</p>', true),
  ('order_shipped', 'in_app', 'am', 'ትዕዛዝ ተልኳል', 'ትዕዛዝ {{orderNumber}} በመንገድ ላይ ነው።', NULL, true),
  ('order_shipped', 'sms', 'am', NULL, 'የመቀለ ገበያ: ትዕዛዝ {{orderNumber}} ተልኳል።', NULL, true),
  ('order_shipped', 'push', 'am', 'ትዕዛዝ ተልኳል', 'ትዕዛዝ {{orderNumber}} ተልኳል።', NULL, true),
  ('order_delivered', 'email', 'am', 'ትዕዛዝ {{orderNumber}} ደርሷል', 'ትዕዛዝዎ {{orderNumber}} ደርሷል።', '<p>ትዕዛዝ <strong>{{orderNumber}}</strong> ደርሷል።</p>', true),
  ('order_delivered', 'in_app', 'am', 'ትዕዛዝ ደርሷል', 'ትዕዛዝ {{orderNumber}} ደርሷል።', NULL, true),
  ('order_delivered', 'sms', 'am', NULL, 'የመቀለ ገበያ: ትዕዛዝ {{orderNumber}} ደርሷል።', NULL, true),
  ('order_delivered', 'push', 'am', 'ትዕዛዝ ደርሷል', 'ትዕዛዝ {{orderNumber}} ደርሷል።', NULL, true),
  ('order_update', 'email', 'am', 'የትዕዛዝ {{orderNumber}} ዝመና', 'ትዕዛዝዎ {{orderNumber}} አሁን {{status}} ነው።', '<p>ትዕዛዝ <strong>{{orderNumber}}</strong> አሁን {{status}} ነው።</p>', true),
  ('order_update', 'in_app', 'am', 'የትዕዛዝ ዝመና', 'ትዕዛዝ {{orderNumber}} አሁን {{status}} ነው።', NULL, true),
  ('order_update', 'sms', 'am', NULL, 'የመቀለ ገበያ: ትዕዛዝ {{orderNumber}} አሁን {{status}}።', NULL, true),
  ('order_update', 'push', 'am', 'የትዕዛዝ ዝመና', 'ትዕዛዝ {{orderNumber}}: {{status}}', NULL, true),
  ('password_reset', 'email', 'am', 'የይለፍ ቃል ድጋሚ ማስቀመጥ', 'የይለፍ ቃልዎን ለመቀየር ይህን ኮድ ይጠቀሙ: {{code}}', '<p>ኮድ: <strong>{{code}}</strong></p>', true),
  ('password_reset', 'in_app', 'am', 'የይለፍ ቃል ድጋሚ ማስቀመጥ', 'የይለፍ ቃል ለመቀየር ኮድ {{code}} ይጠቀሙ።', NULL, true),
  ('password_reset', 'sms', 'am', NULL, 'የመቀለ ገበያ የይለፍ ኮድ: {{code}}', NULL, true),
  ('password_reset', 'push', 'am', 'የይለፍ ቃል', 'ኮድ: {{code}}', NULL, true),
  ('security_otp', 'email', 'am', 'የማረጋገጫ ኮድዎ', 'የመቀለ ገበያ ኮድ: {{code}}። በ10 ደቂቃ ውስጥ ያበቃል።', '<p>ኮድ: <strong>{{code}}</strong></p>', true),
  ('security_otp', 'in_app', 'am', 'የማረጋገጫ ኮድ', 'ኮድዎ {{code}} ነው። በ10 ደቂቃ ውስጥ ያበቃል።', NULL, true),
  ('security_otp', 'sms', 'am', NULL, 'የመቀለ ገበያ ኮድ: {{code}}። በ10 ደቂቃ ያበቃል።', NULL, true),
  ('security_otp', 'push', 'am', 'የማረጋገጫ ኮድ', 'ኮድ: {{code}}', NULL, true),
  ('security_alert', 'email', 'am', 'የደህንነት ማስጠንቀቂያ', '{{message}}', '<p>{{message}}</p>', true),
  ('vendor_approval', 'email', 'am', 'መደብር ጸድቋል', 'የሻጭ መደብርዎ {{storeName}} ጸድቋል።', '<p>መደብርዎ <strong>{{storeName}}</strong> ጸድቋል።</p>', true),
  ('vendor_approval', 'in_app', 'am', 'መደብር ጸድቋል', 'መደብርዎ {{storeName}} ጸድቋል።', NULL, true),
  ('vendor_approval', 'sms', 'am', NULL, 'የመቀለ ገበያ: መደብር {{storeName}} ጸድቋል።', NULL, true),
  ('vendor_approval', 'push', 'am', 'መደብር ጸድቋል', '{{storeName}} ጸድቋል።', NULL, true),
  ('promotion', 'email', 'am', '{{title}}', '{{message}}', '<p>{{message}}</p>', true),
  ('payment_receipt', 'email', 'am', 'የክፍያ ደረሰኝ {{orderNumber}}', 'ለትዕዛዝ {{orderNumber}} {{amount}} ብር ተቀብለናል።', '<p>{{amount}} ብር ለ {{orderNumber}} ተቀብለናል።</p>', true),
  ('payment_receipt', 'in_app', 'am', 'ክፍያ ተቀብሏል', 'ለትዕዛዝ {{orderNumber}} {{amount}} ብር ተቀብለናል።', NULL, true),
  ('payment_receipt', 'sms', 'am', NULL, 'የመቀለ ገበያ: {{amount}} ብር ለ {{orderNumber}} ተከፍሏል።', NULL, true),
  ('payment_receipt', 'push', 'am', 'ክፍያ ተቀብሏል', '{{amount}} ብር ለ {{orderNumber}}።', NULL, true)
ON CONFLICT (slug, channel, locale) DO UPDATE SET
  subject_template = EXCLUDED.subject_template,
  body_template = EXCLUDED.body_template,
  html_template = EXCLUDED.html_template,
  is_active = true;

CREATE INDEX IF NOT EXISTS idx_users_preferred_language ON users(preferred_language);
CREATE INDEX IF NOT EXISTS idx_notification_templates_locale ON notification_templates(locale, slug, channel);
