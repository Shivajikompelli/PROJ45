-- ============================================================================
-- HireRadar — Automated Careers URL & ATS Discovery Updates
-- Verified Companies: 30
-- ============================================================================

begin;

update public.companies set careers_url = 'https://www.amazon.jobs', updated_at = now() where id = 'amazon-hyderabad';
update public.companies set careers_url = 'https://www.bing.com/?ref=aka&shorturl=9849952', updated_at = now() where id = 'microsoft-hyderabad';
update public.companies set careers_url = 'https://www.google.com/about/careers/applications/', updated_at = now() where id = 'google-hyderabad';
update public.companies set careers_url = 'https://careers.wipro.com', updated_at = now() where id = 'wipro-hyderabad';
update public.companies set careers_url = 'https://www.infosys.com/careers', updated_at = now() where id = 'infosys-hyderabad';
update public.companies set careers_url = 'https://www.deloitte.com/global/en/careers/job-search.html', updated_at = now() where id = 'deloitte-hyderabad';
update public.companies set careers_url = 'https://www.accenture.com/us-en/careers?country=US', updated_at = now() where id = 'accenture-hyderabad';
update public.companies set careers_url = 'https://careers.cognizant.com/global-en/', updated_at = now() where id = 'cognizant-hyderabad';
update public.companies set careers_url = 'https://www.capgemini.com/careers/', updated_at = now() where id = 'capgemini-hyderabad';
update public.companies set careers_url = 'https://www.techmahindra.com/careers/', updated_at = now() where id = 'tech-mahindra-hyderabad';
update public.companies set careers_url = 'https://careers.hcltech.com', updated_at = now() where id = 'hcltech-hyderabad';
update public.companies set careers_url = 'https://www.qualcomm.com/company/careers', updated_at = now() where id = 'qualcomm-hyderabad';
update public.companies set careers_url = 'https://careers.servicenow.com', updated_at = now() where id = 'servicenow-hyderabad';
update public.companies set careers_url = 'https://www.salesforce.com/company/careers/?bc=HL', updated_at = now() where id = 'salesforce-hyderabad';
update public.companies set careers_url = 'https://www.jpmorganchase.com/careers', updated_at = now() where id = 'jpmorgan-chase-hyderabad';
update public.companies set careers_url = 'https://www.wellsfargojobs.com/', updated_at = now() where id = 'wells-fargo-hyderabad';
update public.companies set careers_url = 'https://www.novartis.com/careers', updated_at = now() where id = 'novartis-hyderabad';
update public.companies set careers_url = 'https://careers.drreddys.com', updated_at = now() where id = 'dr-reddy-s-laboratories-hyderabad';
update public.companies set careers_url = 'https://www.ibm.com/careers', updated_at = now() where id = 'ibm-hyderabad';
update public.companies set careers_url = 'https://www.hsbc.com/careers', updated_at = now() where id = 'hsbc-hyderabad';
update public.companies set careers_url = 'https://www.cyient.com/careers', updated_at = now() where id = 'cyient-hyderabad';
update public.companies set careers_url = 'https://www.hindustantimes.com/careers', updated_at = now() where id = 'hindustan-times-new-delhi';
update public.companies set careers_url = 'https://www.iima.ac.in/careers', updated_at = now() where id = 'indian-institute-of-management-ahmedabad-ahmedabad';
update public.companies set careers_url = 'http://www.iiml.ac.in/careers', updated_at = now() where id = 'indian-institute-of-management-lucknow-lucknow';
update public.companies set careers_url = 'https://www.rediff.com/careers', updated_at = now() where id = 'rediff-mumbai';
update public.companies set careers_url = 'http://www.asamsahityasabha.com/careers', updated_at = now() where id = 'asam-sahitya-sabha-chandra-kanta-handique-bhawan';
update public.companies set careers_url = 'https://www.gmcakola.in/careers', updated_at = now() where id = 'govt-medical-college-multispeciality-hospital-ak-akola';
update public.companies set careers_url = 'http://www.shiromaniakalidal.org.in/careers', updated_at = now() where id = 'shiromani-akali-dal-chandigarh';
update public.companies set careers_url = 'https://jobs.ashbyhq.com/surveymonkey', updated_at = now(), ats_provider = 'ashby', ats_slug = 'surveymonkey' where id = 'surveymonkey-san-mateo';
update public.companies set careers_url = 'https://aamaadmiparty.org/careers', updated_at = now() where id = 'aam-aadmi-party-new-delhi';

commit;
