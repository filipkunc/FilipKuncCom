#include <stdio.h>

int main(void) {
    puts("Hello from Windows!");
    printf("MSVC %d.%02d\n",
           _MSC_VER / 100, _MSC_VER % 100);
    return 0;
}
