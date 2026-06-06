param(
    [Parameter(ValueFromRemainingArguments=$true)]
    [string[]]$Args
)

aider --model gemini/gemini-2.5-flash @Args
