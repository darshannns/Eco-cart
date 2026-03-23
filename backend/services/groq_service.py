import os
import requests

# This includes fallback behavior and optional Groq API integration.
# Set GROQ_API_KEY in the backend environment to enable live AI suggestions.

def suggest_alternatives(item_name):
    item = item_name.lower()
    suggestions = {
        'beef': [
            {"alternative": "lentils", "reason": "Lentils have much lower emissions and high protein."},
            {"alternative": "chickpeas", "reason": "Chickpeas are sustainable and nutrient-rich."},
            {"alternative": "tofu", "reason": "Tofu has lower carbon footprint than beef."}
        ],
        'cheese': [
            {"alternative": "nutritional yeast", "reason": "Minimal dairy carbon footprint."},
            {"alternative": "tofu-based cheese", "reason": "Plant-based cheese is lower impact."},
            {"alternative": "hummus", "reason": "Hummus is rich and low-carbon."}
        ]
    }
    return suggestions.get(item, [
        {"alternative": "beans", "reason": "Beans are plant-based and low emissions."},
        {"alternative": "seasonal vegetables", "reason": "Locally grown veggies cut transport emissions."},
        {"alternative": "whole grains", "reason": "Whole grains are low-carbon and healthy."}
    ])


def local_spending_advice(report):
    total_spent = float(report.get('total_spent', 0))
    total_transactions = int(report.get('total_transactions', 0))
    average_order_value = float(report.get('average_order_value', 0))
    average_carbon = float(report.get('average_carbon', 0))

    tips = []
    if total_transactions == 0:
        return [
            "Start with one eco-focused purchase this week to begin earning green points.",
            "Choose more plant-based items to keep both carbon and spend lower.",
            "Track every bill in the app so your savings report becomes more accurate."
        ]

    if average_order_value > 300:
        tips.append("Set a per-bill target budget and prioritize essentials before premium items.")
    else:
        tips.append("Your bill size is controlled well. Keep a fixed monthly grocery cap to protect savings.")

    if average_carbon > 10:
        tips.append("Swap at least one high-carbon item per order for lentils, tofu, or seasonal vegetables.")
    else:
        tips.append("Your carbon trend is good. Keep low-carbon staples in every cart to earn steady eco points.")

    projected_monthly = round((total_spent / max(total_transactions, 1)) * 8, 2)
    tips.append(f"At your current trend, estimated spend for 8 similar monthly orders is around Rs. {projected_monthly}.")
    tips.append("Bundle weekly purchases and avoid frequent small impulse orders to reduce extra spend.")
    return tips


def ask_groq_for_spending_advice(report):
    api_key = os.getenv('GROQ_API_KEY', '').strip()
    if not api_key:
        return None

    prompt = (
        "You are a practical finance and sustainability assistant. "
        "Given this user report, provide 4 short and concrete suggestions to save money "
        "and earn more eco points. Keep each tip under 18 words.\n\n"
        f"Report: {report}\n"
        "Return plain numbered lines only."
    )

    try:
        response = requests.post(
            "https://api.groq.com/openai/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            json={
                "model": "llama-3.1-8b-instant",
                "messages": [
                    {"role": "system", "content": "You generate concise, actionable tips."},
                    {"role": "user", "content": prompt},
                ],
                "temperature": 0.4,
                "max_tokens": 220,
            },
            timeout=12,
        )
        response.raise_for_status()
        text = response.json()['choices'][0]['message']['content']
    except Exception:
        return None

    lines = []
    for raw in text.splitlines():
        line = raw.strip()
        if not line:
            continue
        if line[0].isdigit():
            parts = line.split('.', 1)
            line = parts[1].strip() if len(parts) > 1 else line
        lines.append(line)
        if len(lines) == 4:
            break

    return lines or None


def generate_spending_advice(report):
    ai_tips = ask_groq_for_spending_advice(report)
    if ai_tips:
        return {
            'source': 'groq',
            'tips': ai_tips,
        }

    return {
        'source': 'fallback',
        'tips': local_spending_advice(report),
    }
