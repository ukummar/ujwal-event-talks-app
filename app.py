import re
import time
import requests
import xml.etree.ElementTree as ET
from flask import Flask, render_template, jsonify, request

app = Flask(__name__)

# In-memory cache variables
cached_notes = None
last_fetched_time = 0
CACHE_EXPIRY = 600  # 10 minutes in seconds

def clean_html(html_str):
    """Clean HTML to plain text and format links nicely for reading."""
    def replace_link(match):
        url = match.group(1)
        text = match.group(2)
        if url.startswith('/'):
            url = f"https://cloud.google.com{url}"
        return f"{text} ({url})"
    
    # Format standard <a> tags
    temp = re.sub(r'<a\s+[^>]*href="([^"]+)"[^>]*>(.*?)</a>', replace_link, html_str)
    
    # Format lists
    temp = re.sub(r'<li>', ' • ', temp)
    temp = re.sub(r'</li>', '\n', temp)
    
    # Strip remaining HTML tags
    temp = re.sub(r'<[^>]+>', '', temp)
    
    # Standardize whitespace
    lines = [re.sub(r'[ \t]+', ' ', line).strip() for line in temp.splitlines()]
    temp = "\n".join([line for line in lines if line])
    
    return temp

def generate_tweet_text(date, update_type, clean_text, link):
    """Generate a character-limit-safe tweet representation of the update."""
    header = f"🚀 BigQuery [{update_type}] ({date}):\n"
    footer = f"\n\n🔗 {link}" if link else ""
    
    # Twitter 280 character limit safety
    # Let's reserve some buffer room
    max_text_len = 280 - len(header) - len(footer) - 5
    
    if len(clean_text) > max_text_len:
        truncated = clean_text[:max_text_len].rstrip() + "..."
    else:
        truncated = clean_text
        
    return f"{header}{truncated}{footer}"

def parse_feed():
    """Fetch and parse Google Cloud BigQuery release notes Atom feed."""
    url = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    }
    
    response = requests.get(url, headers=headers, timeout=15)
    response.raise_for_status()
    
    root = ET.fromstring(response.content)
    ns = {'atom': 'http://www.w3.org/2005/Atom'}
    
    entries = []
    
    for entry in root.findall('atom:entry', ns):
        title_elem = entry.find('atom:title', ns)
        updated_elem = entry.find('atom:updated', ns)
        link_elem = entry.find('atom:link[@rel="alternate"]', ns)
        content_elem = entry.find('atom:content', ns)
        id_elem = entry.find('atom:id', ns)
        
        date_str = title_elem.text if title_elem is not None else "Unknown Date"
        updated_str = updated_elem.text if updated_elem is not None else ""
        link_str = link_elem.attrib.get('href') if link_elem is not None else "https://cloud.google.com/bigquery/docs/release-notes"
        content_html = content_elem.text if content_elem is not None else ""
        base_id = id_elem.text if id_elem is not None else date_str
        
        # Split individual updates inside the entry using <h3> tags
        parts = re.split(r'<h3>(.*?)</h3>', content_html)
        
        if len(parts) <= 1:
            # Entire content is one block (or no <h3> found)
            clean_text = clean_html(content_html)
            entries.append({
                'id': base_id,
                'date': date_str,
                'updated_iso': updated_str,
                'link': link_str,
                'type': 'Update',
                'content_html': content_html,
                'content_text': clean_text,
                'tweet_text': generate_tweet_text(date_str, 'Update', clean_text, link_str)
            })
        else:
            # We have split parts: [text_before, type1, html1, type2, html2, ...]
            # Iterate in steps of 2 starting at index 1
            for idx, i in enumerate(range(1, len(parts), 2)):
                update_type = parts[i].strip()
                update_html = parts[i+1].strip() if i+1 < len(parts) else ""
                
                if not update_html:
                    continue
                
                clean_text = clean_html(update_html)
                unique_id = f"{base_id}#{update_type}_{idx}"
                
                entries.append({
                    'id': unique_id,
                    'date': date_str,
                    'updated_iso': updated_str,
                    'link': link_str,
                    'type': update_type,
                    'content_html': update_html,
                    'content_text': clean_text,
                    'tweet_text': generate_tweet_text(date_str, update_type, clean_text, link_str)
                })
                
    return entries

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/release-notes', methods=['GET'])
def get_release_notes():
    global cached_notes, last_fetched_time
    
    force_refresh = request.args.get('force', 'false').lower() == 'true'
    current_time = time.time()
    
    # Check if cache is invalid or force refresh requested
    if force_refresh or not cached_notes or (current_time - last_fetched_time > CACHE_EXPIRY):
        try:
            cached_notes = parse_feed()
            last_fetched_time = current_time
            return jsonify({
                'success': True,
                'source': 'live',
                'timestamp': last_fetched_time,
                'data': cached_notes
            })
        except Exception as e:
            if cached_notes:
                # Log error and fall back to cache
                print(f"Error fetching feed: {e}. Falling back to cached data.")
                return jsonify({
                    'success': True,
                    'source': 'cache_fallback',
                    'error_msg': str(e),
                    'timestamp': last_fetched_time,
                    'data': cached_notes
                })
            else:
                return jsonify({
                    'success': False,
                    'error': str(e)
                }), 500
    
    return jsonify({
        'success': True,
        'source': 'cache',
        'timestamp': last_fetched_time,
        'data': cached_notes
    })

if __name__ == '__main__':
    # Flask default is 127.0.0.1:5000
    app.run(debug=True, port=5000)
