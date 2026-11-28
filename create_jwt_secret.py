from random import randint

n=64
ascii_chars = []
chars = []
for i in range(0,n+1):
     rand = randint(33 , 126)
     if rand in [35,40,41,91,93,123,125]:
          pass
     else:
          ascii_chars.append(rand)

for j in ascii_chars:
     chars.append(chr(j))

secret = "".join(chars)

print(secret , len(chars))
