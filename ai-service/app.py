import sys
import json
import PyPDF2
import re

def extract_text_from_pdf(pdf_path):
    text = ""
    try:
        with open(pdf_path, 'rb') as file:
            reader = PyPDF2.PdfReader(file)
            for page in reader.pages:
                page_text = page.extract_text()
                if page_text:
                    text += page_text + " "
    except Exception as e:
        return ""
    return text

def analyze_contract(text):
    # 1. CLEANING: Remove weird spacing and newlines
    clean_text = " ".join(text.split())
    
    # 2. RISK ANALYSIS LOGIC
    # We look for specific "Danger Words" common in legal contracts
    high_risk_keywords = ['penalty', 'termination', 'indemnify', 'liable', 'damages', 'liquidated', 'breach', 'litigation']
    medium_risk_keywords = ['confidentiality', 'warranty', 'jurisdiction', 'arbitration', 'payment terms']
    
    risk_score = 0
    risk_factors = []

    lower_text = clean_text.lower()

    for word in high_risk_keywords:
        if word in lower_text:
            risk_score += 2
            risk_factors.append(word)

    for word in medium_risk_keywords:
        if word in lower_text:
            risk_score += 1
    
    # Calculate Final Risk Level
    final_risk = "Low"
    if risk_score > 5:
        final_risk = "High"
    elif risk_score > 2:
        final_risk = "Medium"

    # 3. SMART SUMMARIZATION LOGIC
    # Instead of the first 100 chars, we look for sentences with key identifying words
    sentences = clean_text.split('.')
    summary_sentences = []
    
    # Try to find the "Purpose" of the contract
    for sentence in sentences:
        s_lower = sentence.lower()
        if len(summary_sentences) < 2: # Limit to 2 sentences
            if 'agreement' in s_lower or 'between' in s_lower or 'purpose' in s_lower or 'whereas' in s_lower:
                if len(sentence) > 20: # Skip short headers
                    summary_sentences.append(sentence.strip())
    
    # Fallback: If no keywords found, take the first 2 substantial sentences
    if not summary_sentences:
        for sentence in sentences[:5]:
            if len(sentence) > 30:
                summary_sentences.append(sentence.strip())
                if len(summary_sentences) >= 2:
                    break
    
    final_summary = ". ".join(summary_sentences) + "."
    
    # If it's still too short (maybe a scanned image?), give a default message
    if len(final_summary) < 10:
        final_summary = "Text could not be extracted. This might be a scanned image PDF."

    return {
        "risk_score": final_risk,
        "summary": final_summary,
        "risk_details": risk_factors # Optional: You could show this too
    }

if __name__ == "__main__":
    # Get file path from Node.js
    file_path = sys.argv[1]
    
    # Run functions
    raw_text = extract_text_from_pdf(file_path)
    
    if not raw_text.strip():
        # Handle empty/unreadable PDFs
        print(json.dumps({
            "risk_score": "Unknown", 
            "summary": "Could not read text. Please ensure PDF is not an image."
        }))
    else:
        analysis = analyze_contract(raw_text)
        # Print JSON so Node.js can read it
        print(json.dumps(analysis))