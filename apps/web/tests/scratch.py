import tkinter as tk
w=tk.Tk()
w.title('Synthetic scratch')
w.geometry('800x500+240+200')
field=tk.Entry(w)
field.pack(expand=True,fill='both')
def log(s):
    with open('/tmp/inputresult','a') as f:f.write(s)
open('/tmp/inputresult','w').close()
field.bind('<Button-1>',lambda e:log('click'))
field.bind('<KeyPress>',lambda e:log(e.char))
w.mainloop()
