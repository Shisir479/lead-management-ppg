-- ============================================================================
-- Realistic Sample Seed Data (Real Estate & E-commerce)
-- Run this in Supabase SQL Editor after schema.sql
-- ============================================================================

INSERT INTO public.leads (
  name, phone, normalized_phone, email, normalized_email,
  source, external_id, business_category, status,
  interested_product_or_project, budget, location, raw_message
) VALUES
  (
    'Tariqul Islam',
    '+8801711223344',
    '8801711223344',
    'tariqul.islam@example.com',
    'tariqul.islam@example.com',
    'facebook_lead_ads',
    'fb_lead_900101',
    'real_estate',
    'new',
    'Green Valley 5 Katha Residential Plot',
    '45,00,000 BDT',
    'Purbachal Sector 12, Dhaka',
    'Interested in corner plot near main road. Please share payment plan.'
  ),
  (
    'Nusrat Jahan',
    '+8801812334455',
    '8801812334455',
    'nusrat.jahan@example.com',
    'nusrat.jahan@example.com',
    'whatsapp',
    'wa_8801812334455',
    'real_estate',
    'interested',
    'Lakeside 3 Katha Plot',
    '32,00,000 BDT',
    'Bashundhara R/A, Dhaka',
    'Hi, I saw your ad on WhatsApp. Can we schedule a site visit this Friday?'
  ),
  (
    'Mahmudul Hasan',
    '+8801911445566',
    '8801911445566',
    NULL,
    NULL,
    'facebook_messenger',
    'psid_4455667788',
    'real_estate',
    'contacted',
    'Commercial Plot 10 Katha',
    '1,20,00,000 BDT',
    'Uttara Sector 15, Dhaka',
    'Please call me on 01911445566 with brochure details.'
  ),
  (
    'Farhana Akter',
    '+8801611556677',
    '8801611556677',
    'farhana.style@example.com',
    'farhana.style@example.com',
    'instagram_dm',
    'ig_7788990011',
    'ecommerce',
    'new',
    'Premium Silk Saree Collection (3-Piece)',
    '8,500 BDT',
    'Dhanmondi, Dhaka',
    'Is the maroon silk saree available in stock? My number is 01611556677.'
  ),
  (
    'Rafiqul Karim',
    '+8801755667788',
    '8801755667788',
    'rafiq.karim@example.com',
    'rafiq.karim@example.com',
    'website_form',
    'web_form_1024',
    'ecommerce',
    'converted',
    'Smart Home Security Camera Bundle',
    '18,000 BDT',
    'Chattogram',
    'Ordered 2 bundles for office and home. Need express delivery.'
  ),
  (
    'Sadia Afrin',
    '+8801511889900',
    '8801511889900',
    'sadia.afrin@example.com',
    'sadia.afrin@example.com',
    'tiktok_lead_gen',
    'tt_lead_554433',
    'ecommerce',
    'lost',
    'Organic Skincare Starter Kit',
    '3,200 BDT',
    'Sylhet',
    'Asked for cash on delivery outside Dhaka.'
  );
