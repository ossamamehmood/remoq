import tkinter as tk
w=tk.Tk()
w.title('Synthetic scratch')
w.geometry('800x500+240+200')
field=tk.Text(w)
field.pack(expand=True,fill='both')
def changed(event=None):
    field.edit_modified(False)
    with open('/tmp/inputresult','w',encoding='utf8') as f:
        f.write(field.get('1.0','end-1c'))
def click(event):
    field.focus_set()
    field.insert('end','click')
    field.mark_set('insert','end-1c')
    return 'break'
changed()
field.bind('<Button-1>',click)
field.bind('<<Modified>>',lambda e: changed() if field.edit_modified() else None)
w.mainloop()
