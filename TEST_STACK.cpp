#include <iostream>
using namespace std;
template <typename T>
class DynamicStack
{
private:
    T* arr;
    size_t capacity;
    int top;
    void resize(size_t new_capacity)
    {
        T* newArray = new T[new_capacity];

        for (size_t i = 0; i <= top; i++)
        {
            newArray[i] = arr[i];
        }
        delete[] arr;
        arr = newArray;
        capacity = new_capacity;
    }

public:
    DynamicStack(size_t cap)
    {
        capacity = cap;
        top = -1;
        arr = new T[capacity];
    }
    ~DynamicStack()
    {
        delete[] arr;
    }

    bool isEmpty()
    {
        return top == -1;
    }
    bool isFull()
    {
        return top == capacity - 1;
    }
    void push(const T& value)
    {
        if (isFull())
        {
            resize(2 * capacity);
        }
        arr[++top] = value;
        cout << value << " pushed Successfully" << endl;
    }

    T pop()
    {
        if (isEmpty())
        {
            cout << "The stack is empty" << endl;
            return T();
        }
        return arr[top--];
    }
    T peek()
    {
        if (isEmpty())
        {
            cout << "The stack is empty" << endl;
            return T();
        }
        return arr[top];
    }
};
int main()
{
    DynamicStack<int> s(2);
    s.push(10);
    s.push(20);
    s.push(30);
    cout << "Top element: " << s.peek() << endl;
    cout << "Popped: " << s.pop() << endl;
    cout << "Top after pop: " << s.peek() << endl;

    return 0;
}
