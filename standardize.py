import os

replacements = {
    "'OPEN'": "'open'",
    '"OPEN"': '"open"',
    "'ASSIGNED'": "'assigned'",
    '"ASSIGNED"': '"assigned"',
    "'IN_PROGRESS'": "'in_progress'",
    '"IN_PROGRESS"': '"in_progress"',
    "'RESOLVED'": "'resolved'",
    '"RESOLVED"': '"resolved"',
    "'VERIFIED'": "'verified'",
    '"VERIFIED"': '"verified"',
    "'ESCALATED'": "'escalated'",
    '"ESCALATED"': '"escalated"',
    "'reporter_id'": "'user_id'",
    '"reporter_id"': '"user_id"',
    "c.status?.toLowerCase() === 'open'": "c.status === 'open'",
    "c.status?.toLowerCase() === 'assigned'": "c.status === 'assigned'",
    "c.status?.toLowerCase() === 'in_progress'": "c.status === 'in_progress'",
}

modified_files = 0
for root, _, files in os.walk('src'):
    for file in files:
        if file.endswith('.tsx') or file.endswith('.ts'):
            path = os.path.join(root, file)
            with open(path, 'r', encoding='utf-8') as f:
                content = f.read()
            
            orig_content = content
            for old, new in replacements.items():
                content = content.replace(old, new)
            
            if content != orig_content:
                with open(path, 'w', encoding='utf-8') as f:
                    f.write(content)
                modified_files += 1

print(f'Modified {modified_files} files.')
